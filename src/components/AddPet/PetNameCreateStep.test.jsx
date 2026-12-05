import React from "react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { toast } from "react-toastify";
import { PetNameCreateStep } from "./PetNameCreateStep";
import { createPetDraft, getPetDraft, updatePetDraft } from "../../utils/Functions/Pets/addPetDraftStore";
import { createPet } from "../../utils/Functions/Pets/createPet";
import { restartAddPetPipeline } from "../../utils/Functions/Pets/startAddPetPipeline";
import { getCurrentUserPetCount } from "../../utils/Functions/Pets/petLimitHelpers";
import { PET_LIMIT_MESSAGE } from "../../utils/Constants/petLimits";
import { fileInputs } from "../../testSupport/dom";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";

jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("../../utils/Functions/Api/apiClient", () => require("../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../../utils/Functions/Pets/createPet", () => ({ createPet: jest.fn() }));
jest.mock("../../utils/Functions/Pets/startAddPetPipeline", () => ({ restartAddPetPipeline: jest.fn() }));
jest.mock("../../utils/Functions/Pets/petLimitHelpers", () => ({ ...jest.requireActual("../../utils/Functions/Pets/petLimitHelpers"), getCurrentUserPetCount: jest.fn() }));

const me = { uid: "u1" };
let n = 0;
// Each test gets its own draft in the (module-level) draft store.
const draft = (over = {}) => createPetDraft({ id: `draft-${++n}`, previewUrl: "blob:rex", uploadStatus: "done", firebaseUrl: "https://storage/rex.jpg", ...over });
// Mounted at its own URL so navigation to any app route (incl. /add-pet/capture) shows up in currentLocation().
const show = (draftId) => renderRoute(<PetNameCreateStep draftId={draftId} currentUser={me} />, { url: "/name-step" });
const next = () => screen.getByRole("button", { name: ">" });
const name = () => screen.getByLabelText("Pet name");

beforeEach(() => getCurrentUserPetCount.mockResolvedValue(0));

it("an unknown or missing draft offers to start again", () => {
  show("nope");
  expect(screen.getByText(/Pet session not found/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Go Home" }));
  expect(currentLocation()).toBe("/home");
});

it("while the photo uploads the name can be typed but not submitted", () => {
  const d = draft({ uploadStatus: "uploading", firebaseUrl: "" });
  show(d.id);
  expect(screen.getByRole("status")).toHaveTextContent("Preparing your photo");
  expect(screen.getByAltText("Captured pet")).toHaveAttribute("src", "blob:rex");
  fireEvent.change(name(), { target: { value: "Rex" } });
  expect(next()).toBeDisabled();
  act(() => updatePetDraft(d.id, { uploadStatus: "done", firebaseUrl: "https://storage/rex.jpg" }));
  expect(screen.queryByRole("status")).toBeNull();
  expect(next()).toBeEnabled();
});

it("a failed upload asks for another photo", () => {
  const d = draft({ uploadStatus: "failed", firebaseUrl: "", previewUrl: "" });
  show(d.id);
  expect(screen.getByRole("status")).toHaveTextContent("Photo upload failed");
  expect(screen.getByText("Photo not available")).toBeInTheDocument();
  fireEvent.change(name(), { target: { value: "Rex" } });
  expect(next()).toBeDisabled();
});

it("a name suggested on the draft (e.g. by AI) fills the field", () => {
  const d = draft({ name: "Bruno" });
  show(d.id);
  expect(name()).toHaveValue("Bruno");
  act(() => updatePetDraft(d.id, { name: "Coco" }));
  expect(name()).toHaveValue("Coco");
  act(() => updatePetDraft(d.id, { name: "" }));
  expect(name()).toHaveValue("Coco");
});

it("creates the pet with the uploaded photo and moves on to the profile", async () => {
  createPet.mockResolvedValue({ uid: "p1" });
  const d = draft();
  show(d.id);
  expect(next()).toBeDisabled(); // no name yet
  fireEvent.change(name(), { target: { value: "  Rex  " } });
  fireEvent.click(next());
  await waitFor(() => expect(currentLocation()).toBe(`/add-pet/profile?draft=${d.id}`));
  expect(createPet).toHaveBeenCalledWith({ name: "Rex", imageUrl: "https://storage/rex.jpg" });
  expect(getPetDraft(d.id)).toEqual(expect.objectContaining({ name: "Rex", createPetStatus: "done", createdPetUid: "p1" }));
});

it("a pet already created for this draft isn't created twice", async () => {
  const d = draft({ name: "Rex", createdPetUid: "p1", createPetStatus: "done" });
  show(d.id);
  fireEvent.click(next());
  await waitFor(() => expect(currentLocation()).toBe(`/add-pet/profile?draft=${d.id}`));
  expect(createPet).not.toHaveBeenCalled();
  expect(getCurrentUserPetCount).not.toHaveBeenCalled();
});

it("members at the pet limit are stopped", async () => {
  getCurrentUserPetCount.mockResolvedValue(1000);
  const d = draft({ name: "Rex" });
  show(d.id);
  fireEvent.click(next());
  await waitFor(() => expect(toast.warning).toHaveBeenCalledWith(PET_LIMIT_MESSAGE));
  expect(createPet).not.toHaveBeenCalled();
  expect(next()).toBeEnabled();
});

it("if another step is already creating the pet, it says so", async () => {
  const d = draft({ name: "Rex", createPetStatus: "processing" });
  show(d.id);
  fireEvent.click(next());
  await waitFor(() => expect(toast.info).toHaveBeenCalledWith("Creating your pet profile. Please wait."));
  expect(createPet).not.toHaveBeenCalled();
});

it("if the pet was created meanwhile, it goes straight on", async () => {
  const d = draft({ name: "Rex" });
  getCurrentUserPetCount.mockImplementation(async () => {
    updatePetDraft(d.id, { createdPetUid: "p9", createPetStatus: "done" });
    return 0;
  });
  show(d.id);
  fireEvent.click(next());
  await waitFor(() => expect(currentLocation()).toBe(`/add-pet/profile?draft=${d.id}`));
  expect(createPet).not.toHaveBeenCalled();
});

it("a finished draft with no pet does nothing more", async () => {
  const d = draft({ name: "Rex", createPetStatus: "done" });
  show(d.id);
  fireEvent.click(next());
  await waitFor(() => expect(next()).toBeEnabled());
  expect(createPet).not.toHaveBeenCalled();
  expect(toast.info).not.toHaveBeenCalled();
});

it("a failed create resets the draft and starts the flow again", async () => {
  createPet.mockRejectedValue(new Error("500"));
  const d = draft({ name: "Rex" });
  show(d.id);
  fireEvent.click(next());
  await waitFor(() => expect(currentLocation()).toBe("/add-pet/capture"));
  expect(toast.error).toHaveBeenCalledWith("We ran into an issue on our end while saving your pet. Please try adding your pet again.");
  expect(getPetDraft(d.id)).toEqual(expect.objectContaining({ createPetStatus: "pending", createdPetUid: "" }));
});

it("the pencil lets the member retake or pick another photo", () => {
  const click = jest.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
  const d = draft();
  show(d.id);
  fireEvent.click(screen.getByRole("button", { name: "Change pet image" }));
  fireEvent.click(screen.getByRole("button", { name: "Click" }));
  fireEvent.click(screen.getByRole("button", { name: "Gallery" }));
  expect(click).toHaveBeenCalledTimes(2);
  click.mockRestore();

  fireEvent.change(fileInputs()[1], { target: { files: [] } });
  expect(restartAddPetPipeline).not.toHaveBeenCalled();
  const photo = new File(["x"], "new.jpg", { type: "image/jpeg" });
  fireEvent.change(fileInputs()[0], { target: { files: [photo] } });
  expect(restartAddPetPipeline).toHaveBeenCalledWith({ draftId: d.id, file: photo, currentUser: me });
  expect(screen.queryByRole("button", { name: "Gallery" })).toBeNull();
});
