import React from "react";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MatchRequests } from "./MatchRequests";
import { useAuth } from "../../contexts/AuthContext";
import {
  acceptMatchRequest,
  blockPetForMatching,
  cancelMatchRequest,
  fetchBlockedPets,
  fetchMatchRequests,
  rejectMatchRequest,
  saveMatchNote,
  unblockPetForMatching,
} from "../../utils/Functions/Match/matchApi";
import { toast } from "react-toastify";
import { currentLocation, currentLocationState, renderRoute } from "../../testSupport/renderRoute";
import { containerOf } from "../../testSupport/dom";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), success: jest.fn() } }));
jest.mock("../../utils/Functions/Others/resolveS3Url", () => ({ resolveS3Url: (u) => u }));
jest.mock("../../utils/Functions/Api/apiClient", () => require("../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../../utils/Functions/Match/matchApi", () => ({
  ...jest.requireActual("../../utils/Functions/Match/matchApi"),
  acceptMatchRequest: jest.fn(),
  blockPetForMatching: jest.fn(),
  cancelMatchRequest: jest.fn(),
  fetchBlockedPets: jest.fn(),
  fetchMatchRequests: jest.fn(),
  rejectMatchRequest: jest.fn(),
  saveMatchNote: jest.fn(),
  unblockPetForMatching: jest.fn(),
}));

const bruno = { uid: "m1", name: "Bruno", breed: "Lab", gender: "Male", location: { city: "Pune" }, profilePhoto: "https://img/bruno.jpg" };
const daisy = { uid: "o1", name: "Daisy", breed: "Beagle", gender: "Female", location: { city: "Goa" }, photos: [{ url: "https://img/daisy.jpg" }] };
const rex = { uid: "o2", name: "Rex" };
const me = { userName: "asha", firstName: "Asha" };
const ravi = { userName: "ravi", firstName: "Ravi", lastName: "K" };

// Received: Daisy's family asked to match with my Bruno. Sent: I asked Rex's family.
const received = [
  { uid: "r1", status: "INITIATED", fromUserName: "ravi", fromUser: ravi, fromPet: daisy, toUser: me, toPet: bruno, createdAt: Date.UTC(2026, 10, 5), initiaterComments: "Daisy is calm" },
  { uid: "r2", status: "ACCEPTED", fromUserName: "ravi", fromUser: ravi, fromPet: { uid: "o3", name: "Coco" }, toUser: me, toPet: bruno, createdAt: "2026-11-01T00:00:00Z" },
];
const sent = [
  { uid: "s1", status: "INITIATED", fromUserName: "asha", fromUser: me, fromPet: bruno, toUser: { userName: "neha" }, toPet: rex, createdAt: "not a date" },
  { uid: "s2", status: "CONFIRMED", fromUserName: "asha", fromUser: me, fromPet: bruno, toUser: {}, toPet: {}, followerComments: "See you Sunday" },
  { uid: "r2", status: "ACCEPTED", fromUserName: "ravi", fromUser: ravi, fromPet: { uid: "o3", name: "Coco" }, toUser: me, toPet: bruno },
];
const blockedPairs = [
  { myPet: bruno, blockedUid: "o9", blockedPet: { uid: "o9", name: "Max", breed: "Pug", location: { city: "Delhi" } } },
  { myPet: { uid: "m2" }, blockedUid: "gone", blockedPet: null },
];

const open = (url = "/match-making/requests") => renderRoute(<MatchRequests />, { url, path: "/match-making/requests" });
const card = (title) => containerOf(screen.getByRole("heading", { name: title }), ".mr-card");
const tab = (name) => fireEvent.click(screen.getByRole("tab", { name }));

beforeEach(() => {
  localStorage.setItem("username", "asha");
  useAuth.mockReturnValue({ currentUser: { uid: "u1" } });
  fetchMatchRequests.mockImplementation((box) => Promise.resolve(box === "received" ? received : sent));
  fetchBlockedPets.mockResolvedValue(blockedPairs);
});

afterEach(() => localStorage.clear());

it("guests are sent to sign in", () => {
  useAuth.mockReturnValue({ currentUser: null });
  open();
  expect(currentLocation()).toMatch(/^\/home\?signin=1/);
  expect(fetchMatchRequests).not.toHaveBeenCalled();
});

it("received requests show the other pet, owner, date, status and notes", async () => {
  open();
  expect(await screen.findByRole("heading", { name: "Daisy → Bruno" })).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "Received" })).toHaveAttribute("aria-selected", "true");
  const r1 = within(card("Daisy → Bruno"));
  expect(r1.getByText("Beagle · Female · Goa")).toBeInTheDocument();
  expect(r1.getByText(/^From Ravi K · \d/)).toBeInTheDocument();
  expect(r1.getByText("Pending")).toBeInTheDocument();
  expect(r1.getByText("Ravi K:")).toBeInTheDocument();
  expect(r1.getByText(/Daisy is calm/)).toBeInTheDocument();
  expect(r1.getByRole("img", { name: "Daisy" })).toHaveAttribute("src", "https://img/daisy.jpg");
  expect(r1.getByRole("button", { name: "Accept" })).toBeInTheDocument();
  expect(r1.getByRole("button", { name: "Decline" })).toBeInTheDocument();
  expect(r1.getByRole("button", { name: "Block" })).toBeInTheDocument();
  expect(within(card("Coco → Bruno")).getByText("Accepted")).toBeInTheDocument();
  expect(within(card("Coco → Bruno")).queryByRole("button", { name: "Accept" })).toBeNull();
});

it("accept, decline and block run the action, confirm it and refresh quietly", async () => {
  acceptMatchRequest.mockResolvedValue({});
  rejectMatchRequest.mockResolvedValue({});
  blockPetForMatching.mockResolvedValue({});
  open();
  await screen.findByRole("heading", { name: "Daisy → Bruno" });

  fireEvent.click(within(card("Daisy → Bruno")).getByRole("button", { name: "Accept" }));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Match accepted!"));
  expect(acceptMatchRequest).toHaveBeenCalledWith("r1");
  await waitFor(() => expect(fetchMatchRequests).toHaveBeenCalledTimes(4));
  expect(screen.queryByText("Loading…")).toBeNull();

  fireEvent.click(within(card("Daisy → Bruno")).getByRole("button", { name: "Decline" }));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Request declined."));
  expect(rejectMatchRequest).toHaveBeenCalledWith("r1");

  fireEvent.click(within(card("Daisy → Bruno")).getByRole("button", { name: "Block" }));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Daisy won't be suggested to Bruno again."));
  expect(blockPetForMatching).toHaveBeenCalledWith("m1", "o1");
});

it("a failing action is reported and the buttons come back", async () => {
  acceptMatchRequest.mockRejectedValue(new Error("Request expired"));
  open();
  await screen.findByRole("heading", { name: "Daisy → Bruno" });
  const accept = within(card("Daisy → Bruno")).getByRole("button", { name: "Accept" });
  fireEvent.click(accept);
  expect(accept).toBeDisabled();
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Request expired"));
  expect(accept).toBeEnabled();
});

it("sent requests can be withdrawn; unknown names and bad dates degrade gracefully", async () => {
  cancelMatchRequest.mockResolvedValue({});
  open();
  await screen.findByRole("heading", { name: "Daisy → Bruno" });
  tab("Sent");
  const s1 = within(card("Bruno → Rex"));
  expect(s1.getByText("Sent to neha")).toBeInTheDocument();
  expect(s1.queryByRole("button", { name: "Accept" })).toBeNull();
  fireEvent.click(s1.getByRole("button", { name: "Withdraw" }));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Request withdrawn."));
  expect(cancelMatchRequest).toHaveBeenCalledWith("s1");

  const s2 = within(card("Bruno → a pet"));
  expect(s2.getByText("Sent to a Milo member")).toBeInTheDocument();
  expect(s2.getByText("Confirmed")).toBeInTheDocument();
  expect(s2.queryByRole("button", { name: "Block" })).toBeNull(); // no other pet to block
  expect(s2.getByText("a Milo member:")).toBeInTheDocument();
});

it("matches combine accepted requests from both lists without duplicates", async () => {
  open();
  await screen.findByRole("heading", { name: "Daisy → Bruno" });
  tab("Matches");
  expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Coco → Bruno", "Bruno → a pet"]);
});

it("opens the other pet's read-only profile from its photo", async () => {
  open();
  await screen.findByRole("heading", { name: "Daisy → Bruno" });
  fireEvent.click(within(card("Daisy → Bruno")).getByRole("img", { name: "Daisy" }));
  expect(currentLocation()).toBe("/pet/o1");
  expect(currentLocationState()).toEqual({ readOnly: true, source: "match-requests" });
});

it("a photo without a pet does nothing; broken photos fall back to the avatar", async () => {
  open();
  await screen.findByRole("heading", { name: "Daisy → Bruno" });
  tab("Sent");
  const noPet = within(card("Bruno → a pet")).getByRole("img", { name: "Pet" });
  fireEvent.click(noPet);
  expect(screen.getByRole("heading", { name: "Bruno → a pet" })).toBeInTheDocument();
  fireEvent.error(noPet);
  expect(noPet.getAttribute("src")).not.toBe("");
});

it("blocked tab lists blocked pets and can unblock", async () => {
  unblockPetForMatching.mockResolvedValue({});
  open("/match-making/requests?tab=blocked");
  expect(await screen.findByRole("heading", { name: "Max" })).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "Blocked" })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByText("Pug · Delhi")).toBeInTheDocument();
  expect(screen.getByText("Blocked for Bruno")).toBeInTheDocument();
  expect(screen.getByText("Blocked for your pet")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "A pet that's no longer on Milo" })).toBeInTheDocument();

  fireEvent.click(within(card("Max")).getByRole("button", { name: "Unblock" }));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Max can be suggested to Bruno again."));
  expect(unblockPetForMatching).toHaveBeenCalledWith("m1", "o9");

  fireEvent.click(within(card("A pet that's no longer on Milo")).getByRole("button", { name: "Unblock" }));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("This pet can be suggested to your pet again."));

  const maxPhoto = within(card("Max")).getByRole("img", { name: "Max" });
  fireEvent.error(maxPhoto);
  fireEvent.click(maxPhoto);
  expect(currentLocation()).toBe("/pet/o9");
});

it("empty states per tab; an unknown ?tab falls back to Received", async () => {
  fetchMatchRequests.mockResolvedValue([]);
  fetchBlockedPets.mockResolvedValue([]);
  open("/match-making/requests?tab=bogus");
  expect(await screen.findByText("No requests for your pets yet.")).toBeInTheDocument();
  tab("Sent");
  expect(screen.getByText("You haven't sent any match requests yet.")).toBeInTheDocument();
  tab("Matches");
  expect(screen.getByText("No accepted matches yet.")).toBeInTheDocument();
  tab("Blocked");
  expect(screen.getByText("You haven't blocked any pets.")).toBeInTheDocument();
});

it("load failures are reported separately for requests and blocked pets", async () => {
  fetchBlockedPets.mockRejectedValue(new Error("down"));
  open();
  await screen.findByRole("heading", { name: "Daisy → Bruno" });
  expect(toast.error).toHaveBeenCalledWith("We couldn't load your blocked pets.");
  cleanup();

  fetchMatchRequests.mockRejectedValue(new Error("down"));
  open();
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("We couldn't load your match requests."));
  expect(await screen.findByText("No requests for your pets yet.")).toBeInTheDocument();
});

it("back to finding matches", async () => {
  open();
  await screen.findByRole("heading", { name: "Daisy → Bruno" });
  fireEvent.click(screen.getByRole("button", { name: "← Find matches" }));
  expect(currentLocation()).toBe("/match-making");
});

describe("notes", () => {
  it("adds my note on a received request and keeps the list in sync", async () => {
    saveMatchNote.mockResolvedValue({});
    open();
    await screen.findByRole("heading", { name: "Daisy → Bruno" });
    const r1 = within(card("Daisy → Bruno"));
    fireEvent.click(r1.getByRole("button", { name: "+ Add a note" }));
    expect(r1.getByRole("button", { name: "Save note" })).toBeDisabled();
    fireEvent.change(r1.getByRole("textbox", { name: "Your note" }), { target: { value: "  Sunday works  " } });
    fireEvent.click(r1.getByRole("button", { name: "Save note" }));
    expect(await r1.findByText("You:")).toBeInTheDocument();
    expect(r1.getByText(/Sunday works/)).toBeInTheDocument();
    expect(saveMatchNote).toHaveBeenCalledWith("r1", false, "  Sunday works  ");
    expect(toast.success).toHaveBeenCalledWith("Note saved.");
  });

  it("edits my existing note on a sent request; cancel restores it", async () => {
    saveMatchNote.mockRejectedValueOnce(new Error("Keep the note under 500 characters.")).mockResolvedValueOnce({});
    const withMine = sent.map((r) => (r.uid === "s1" ? { ...r, initiaterComments: "Rex looks lovely" } : r));
    fetchMatchRequests.mockImplementation((box) => Promise.resolve(box === "received" ? received : withMine));
    open("/match-making/requests?tab=sent");
    await screen.findByRole("heading", { name: "Bruno → Rex" });
    const s1 = within(card("Bruno → Rex"));
    fireEvent.click(s1.getByRole("button", { name: "Edit" }));
    const box = s1.getByRole("textbox", { name: "Your note" });
    expect(box).toHaveValue("Rex looks lovely");
    fireEvent.change(box, { target: { value: "changed" } });
    fireEvent.click(s1.getByRole("button", { name: "Cancel" }));
    expect(s1.getByText(/Rex looks lovely/)).toBeInTheDocument();

    fireEvent.click(s1.getByRole("button", { name: "Edit" }));
    fireEvent.change(s1.getByRole("textbox", { name: "Your note" }), { target: { value: "Meet Sunday?" } });
    fireEvent.click(s1.getByRole("button", { name: "Save note" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Keep the note under 500 characters."));
    expect(s1.getByRole("textbox", { name: "Your note" })).toHaveValue("Meet Sunday?");
    fireEvent.click(s1.getByRole("button", { name: "Save note" }));
    expect(await s1.findByText(/Meet Sunday\?/)).toBeInTheDocument();
    expect(saveMatchNote).toHaveBeenLastCalledWith("s1", true, "Meet Sunday?");
  });
});
