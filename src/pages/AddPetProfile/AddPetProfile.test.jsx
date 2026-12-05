import React from "react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { AddPetProfile } from "./AddPetProfile";
import { useAuth } from "../../contexts/AuthContext";
import { createPetDraft, getPetDraft, updatePetDraft } from "../../utils/Functions/Pets/addPetDraftStore";
import { updatePetFromAi } from "../../utils/Functions/Pets/updatePetFromAi";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("../../components/PetLookupDatalists", () => ({ PetLookupDatalists: () => null, PET_BREED_LIST_ID: "breeds", PET_TYPE_LIST_ID: "types" }));
jest.mock("../../utils/Functions/Pets/updatePetFromAi", () => ({ updatePetFromAi: jest.fn() }));

const AI = { petType: "Dog", breed: "Beagle", breedCategory: "Hound", origin: "UK", avgMass: "10kg", lifespan: "12y", description: "Friendly scent hound" };
let seq = 0;
const draft = (over = {}) =>
  createPetDraft({ id: `d${++seq}`, name: "Bruno", previewUrl: "blob:preview", firebaseUrl: "https://fb/bruno.jpg", createdPetUid: "p1", aiStatus: "done", aiResult: AI, ...over });
const open = (id) => renderRoute(<AddPetProfile />, { url: id === undefined ? "/add-pet/profile" : `/add-pet/profile?draft=${id}`, path: "/add-pet/profile" });
const save = () => screen.getByRole("button", { name: /^Save|Saving/ });

beforeEach(() => useAuth.mockReturnValue({ currentUser: { uid: "u1" } }));

it("guests are sent home", () => {
  useAuth.mockReturnValue({ currentUser: null });
  open(draft().id);
  expect(currentLocation()).toBe("/home");
});

it("a missing or unknown draft offers a way home", () => {
  open();
  expect(screen.getByText(/Pet session not found/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Go Home" }));
  expect(currentLocation()).toBe("/home");
});

it("a draft whose pet was never created goes back to the name step", () => {
  const { id } = draft({ createdPetUid: "" });
  open(id);
  fireEvent.click(screen.getByRole("button", { name: "Back to name step" }));
  expect(currentLocation()).toBe(`/add-pet/capture?draft=${id}`);
});

it("prefills from the AI result and saves the merged details", async () => {
  updatePetFromAi.mockResolvedValue({});
  const { id } = draft();
  open(id);
  expect(screen.getByRole("heading", { name: "Bruno" })).toBeInTheDocument();
  expect(screen.getByText("Review details and tap Save when you are ready.")).toBeInTheDocument();
  expect(screen.getByRole("img", { name: "Bruno" })).toHaveAttribute("src", "blob:preview");
  ["Dog", "Beagle", "Hound", "UK", "10kg", "12y", "Friendly scent hound"].forEach((v) => expect(screen.getByText(v)).toBeInTheDocument());

  fireEvent.click(screen.getByRole("button", { name: "Edit Breed" }));
  fireEvent.change(screen.getByRole("combobox", { name: "Breed" }), { target: { value: "Lab" } });
  fireEvent.click(screen.getByRole("button", { name: "Edit about" }));
  fireEvent.change(screen.getByRole("textbox", { name: "About" }), { target: { value: "Calm" } });
  fireEvent.click(save());

  await waitFor(() => expect(currentLocation()).toBe("/my-pets"));
  expect(updatePetFromAi).toHaveBeenCalledWith({ uid: "p1", name: "Bruno", imageUrl: "https://fb/bruno.jpg", aiData: { ...AI, breed: "Lab", description: "Calm" } });
  expect(getPetDraft(id)).toMatchObject({ updatePetStatus: "done", aiStatus: "done", aiResult: expect.objectContaining({ breed: "Lab" }) });
});

it("a failed save records the error on the draft and shows it", async () => {
  updatePetFromAi.mockRejectedValue(new Error("Update failed"));
  const { id } = draft();
  open(id);
  fireEvent.click(save());
  expect(await screen.findByText("Update failed")).toBeInTheDocument();
  expect(getPetDraft(id).updatePetStatus).toBe("failed");
  expect(save()).toBeEnabled();
});

it("while the AI is still analysing: loading rows, save locked; unlocks when analysis settles", () => {
  const { id } = draft({ aiStatus: "processing", aiResult: null, name: "", previewUrl: "" });
  open(id);
  expect(screen.getByRole("heading", { name: "Your Pet" })).toBeInTheDocument();
  expect(screen.getByText("Analyzing pet details in the background…")).toBeInTheDocument();
  expect(screen.getAllByText("Loading...")).toHaveLength(6);
  expect(screen.getByText("No photo")).toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("Save unlocks when photo analysis succeeds or cannot complete.");
  expect(save()).toBeDisabled();

  act(() => {
    updatePetDraft(id, { aiStatus: "failed", aiError: "Vision unavailable" });
  });
  expect(screen.getByText("Auto-detect did not complete — you can still edit and save.")).toBeInTheDocument();
  expect(screen.getByText("Vision unavailable")).toBeInTheDocument();
  expect(screen.queryByText("Loading...")).toBeNull();
  expect(screen.getByText("Tap pencil icon to add details.")).toBeInTheDocument();
  expect(save()).toBeEnabled();
});

it("stops showing loading rows after a minute without an AI answer", () => {
  jest.useFakeTimers();
  try {
    open(draft({ aiStatus: "pending", aiResult: null }).id);
    expect(screen.getAllByText("Loading...")).toHaveLength(6);
    act(() => {
      jest.advanceTimersByTime(60 * 1000);
    });
    expect(screen.queryByText("Loading...")).toBeNull();
    expect(screen.getAllByText("—")).toHaveLength(6);
  } finally {
    jest.useRealTimers();
  }
});

it("shows Saving… while an update is in flight", () => {
  open(draft({ updatePetStatus: "processing" }).id);
  expect(save()).toHaveTextContent("Saving...");
  expect(save()).toBeDisabled();
});

it("values typed before the AI answers are kept when it arrives", () => {
  const { id } = draft({ aiStatus: "processing", aiResult: null });
  open(id);
  fireEvent.click(screen.getByRole("button", { name: "Edit Pet Type" }));
  fireEvent.change(screen.getByRole("combobox", { name: "Pet Type" }), { target: { value: "Cat" } });
  act(() => {
    updatePetDraft(id, { aiStatus: "done", aiResult: AI });
  });
  expect(screen.getByRole("combobox", { name: "Pet Type" })).toHaveValue("Cat");
  expect(screen.getByText("Beagle")).toBeInTheDocument();
});
