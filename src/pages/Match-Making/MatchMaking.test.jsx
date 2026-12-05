import React from "react";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MatchMaking } from "./MatchMaking";
import { useAuth } from "../../contexts/AuthContext";
import { getPets } from "../../utils/Functions/Pets/getPets";
import { findMatchPets, markNotInterested, sendMatchRequest } from "../../utils/Functions/Match/matchApi";
import { toast } from "react-toastify";
import { currentLocation, currentLocationState, renderRoute } from "../../testSupport/renderRoute";
import { containerOf } from "../../testSupport/dom";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("../../components/SEO", () => ({ SEO: () => null }));
jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), success: jest.fn() } }));
jest.mock("../../utils/Functions/Others/resolveS3Url", () => ({ resolveS3Url: (u) => u }));
jest.mock("../../utils/Functions/Pets/getPets", () => ({ getPets: jest.fn() }));
jest.mock("../../utils/Functions/Match/matchApi", () => ({ findMatchPets: jest.fn(), markNotInterested: jest.fn(), sendMatchRequest: jest.fn() }));

const PLACEHOLDER = "https://via.placeholder.com/400x600?text=No+Image";
const candidate = (i, over = {}) => ({ uid: `c${i}`, name: `Pet ${i}`, breed: "Beagle", petType: "Dog", gender: "Male", location: { city: "Pune", state: "MH" }, profilePhoto: `https://img/c${i}.jpg`, ...over });
const page = (from, count) => Array.from({ length: count }, (_, k) => candidate(from + k));
const open = () => renderRoute(<MatchMaking />, { url: "/match-making" });
const cardOf = (titleElement) => containerOf(titleElement, ".swipe-card");
const trackOffset = () => containerOf(screen.getByText("Pet 1"), ".carousel-track").style.transform;

// Role queries recompute names for every (deep) card button, so with 10+ cards query the arrow once.
const clickNext = (times) => {
  const next = screen.getByLabelText("Next pets");
  for (let i = 0; i < times; i += 1) fireEvent.click(next);
};

beforeEach(() => {
  window.innerWidth = 1024; // two cards per view
  useAuth.mockReturnValue({ currentUser: { uid: "u1" } });
  getPets.mockResolvedValue([{ uid: "m1", name: "Bruno", breed: "Lab" }, { uid: "m2", name: "" }]);
  findMatchPets.mockResolvedValue(page(1, 3));
});

it("guests are sent to sign in", () => {
  useAuth.mockReturnValue({ currentUser: null });
  open();
  expect(currentLocation()).toMatch(/^\/home\?signin=1/);
  expect(getPets).not.toHaveBeenCalled();
});

it("suggests pets for my first pet, with all card details", async () => {
  open();
  expect(await screen.findByText("Pet 1")).toBeInTheDocument();
  expect(findMatchPets).toHaveBeenCalledWith({ forPetUid: "m1", pageNo: 1, pageSize: 10 });
  expect(screen.getByLabelText("Matching as")).toHaveValue("m1");
  expect(screen.getByText("Bruno · Lab")).toBeInTheDocument();
  expect(screen.getByText("Unnamed pet")).toBeInTheDocument();
  expect(screen.getAllByText("Pune, MH")).toHaveLength(3);
  expect(screen.getByAltText("Pet 1")).toHaveAttribute("src", "https://img/c1.jpg");
});

it("card placeholders for sparse records; broken photos fall back", async () => {
  findMatchPets.mockResolvedValue([candidate(1, { name: "", breed: "", petType: "", gender: "", location: {}, profilePhoto: "", photos: [{ url: "https://img/p.jpg" }] }), candidate(2, { profilePhoto: "", photos: ["https://img/raw.jpg"] }), candidate(3, { profilePhoto: "" })]);
  open();
  expect(await screen.findByText("Unnamed pet", { selector: "h3" })).toBeInTheDocument(); // not my unnamed pet's <option>
  ["Breed", "Pet type", "Gender", "Location"].forEach((t) => expect(screen.getByText(t)).toBeInTheDocument());
  expect(screen.getByAltText("Pet")).toHaveAttribute("src", "https://img/p.jpg");
  expect(screen.getByAltText("Pet 2")).toHaveAttribute("src", "https://img/raw.jpg");
  const noPhoto = screen.getByAltText("Pet 3");
  expect(noPhoto).toHaveAttribute("src", PLACEHOLDER);
  const broken = screen.getByAltText("Pet 2");
  fireEvent.error(broken);
  expect(broken).toHaveAttribute("src", PLACEHOLDER);
});

it("switching 'matching as' reloads suggestions for that pet", async () => {
  open();
  await screen.findByText("Pet 1");
  findMatchPets.mockResolvedValueOnce([candidate(9)]);
  fireEvent.change(screen.getByLabelText("Matching as"), { target: { value: "m2" } });
  expect(await screen.findByText("Pet 9")).toBeInTheDocument();
  expect(findMatchPets).toHaveBeenLastCalledWith({ forPetUid: "m2", pageNo: 1, pageSize: 10 });
});

it("like sends a match request and removes the pet from the feed", async () => {
  sendMatchRequest.mockResolvedValue({});
  open();
  fireEvent.click(await screen.findByLabelText("Send match request to Pet 1"));
  await waitFor(() => expect(screen.queryByText("Pet 1")).toBeNull());
  expect(sendMatchRequest).toHaveBeenCalledWith("m1", "c1");
  expect(toast.success).toHaveBeenCalledWith("Match request sent to Pet 1's family.");
  expect(currentLocation).toThrow(); // liking doesn't open the profile
});

it("like for an unnamed pet; a failed like keeps the pet", async () => {
  findMatchPets.mockResolvedValue([candidate(1, { name: "" }), candidate(2)]);
  sendMatchRequest.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("Already requested"));
  open();
  fireEvent.click(await screen.findByLabelText("Send match request to this pet"));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Match request sent to this pet's family."));
  fireEvent.click(screen.getByLabelText("Send match request to Pet 2"));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Already requested"));
  expect(screen.getByText("Pet 2")).toBeInTheDocument();
  expect(screen.getByLabelText("Send match request to Pet 2")).toBeEnabled();
});

it("pass hides the pet; a failed pass is reported", async () => {
  markNotInterested.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("Try again"));
  open();
  fireEvent.click(await screen.findByLabelText("Not interested in Pet 1"));
  await waitFor(() => expect(screen.queryByText("Pet 1")).toBeNull());
  expect(markNotInterested).toHaveBeenCalledWith("m1", "c1");
  fireEvent.click(screen.getByLabelText("Not interested in Pet 2"));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Try again"));
  expect(screen.getByText("Pet 2")).toBeInTheDocument();
});

it("one action at a time: a second tap while busy is ignored", async () => {
  let finish;
  sendMatchRequest.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
  open();
  fireEvent.click(await screen.findByLabelText("Send match request to Pet 1"));
  expect(screen.getByLabelText("Send match request to Pet 1")).toBeDisabled();
  fireEvent.click(screen.getByLabelText("Send match request to Pet 2"));
  fireEvent.click(screen.getByLabelText("Not interested in Pet 3"));
  expect(sendMatchRequest).toHaveBeenCalledTimes(1);
  expect(markNotInterested).not.toHaveBeenCalled();
  await act(async () => finish({}));
});

it("a card opens the pet's read-only profile by click or keyboard", async () => {
  open();
  fireEvent.keyDown(cardOf(await screen.findByText("Pet 2")), { key: "Tab" });
  expect(cardOf(screen.getByText("Pet 2"))).toHaveAttribute("role", "button");
  expect(cardOf(screen.getByText("Pet 2"))).toHaveAttribute("tabindex", "0");
  fireEvent.keyDown(cardOf(screen.getByText("Pet 2")), { key: "Enter" });
  expect(currentLocation()).toBe("/pet/c2");
  expect(currentLocationState()).toEqual({ readOnly: true, source: "match-making" });
  cleanup();
  open();
  fireEvent.keyDown(cardOf(await screen.findByText("Pet 1")), { key: " " });
  expect(currentLocation()).toBe("/pet/c1");
  cleanup();
  open();
  fireEvent.click(cardOf(await screen.findByText("Pet 3")));
  expect(currentLocation()).toBe("/pet/c3");
});

it("carousel arrows wrap around and are disabled when everything fits", async () => {
  open();
  await screen.findByText("Pet 1");
  expect(trackOffset()).toBe("translateX(-0%)");
  fireEvent.click(screen.getByLabelText("Next pets"));
  expect(trackOffset()).toBe("translateX(-50%)");
  fireEvent.click(screen.getByLabelText("Next pets"));
  expect(trackOffset()).toBe("translateX(-0%)");
  fireEvent.click(screen.getByLabelText("Previous pets"));
  expect(trackOffset()).toBe("translateX(-50%)");
  fireEvent.click(screen.getByLabelText("Previous pets"));
  expect(trackOffset()).toBe("translateX(-0%)");
  cleanup();

  findMatchPets.mockResolvedValue(page(1, 2));
  open();
  await screen.findByText("Pet 1");
  expect(screen.getByLabelText("Next pets")).toBeDisabled();
  expect(screen.getByLabelText("Previous pets")).toBeDisabled();
});

it("cards per view follow the window width", async () => {
  open();
  await screen.findByText("Pet 1");
  for (const [width, perView] of [[500, 1], [1200, 3], [1600, 4]]) {
    window.innerWidth = width;
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(containerOf(screen.getByText("Pet 1"), ".carousel-slide").style.flex).toBe(`0 0 ${100 / perView}%`);
  }
});

it("loads the next page as the carousel nears the end, skipping duplicates", async () => {
  findMatchPets.mockImplementation(({ pageNo }) => Promise.resolve(pageNo === 1 ? page(1, 10) : [candidate(10), candidate(11)]));
  open();
  await screen.findByText("Pet 1");
  expect(findMatchPets).toHaveBeenCalledTimes(1);
  clickNext(6);
  expect(await screen.findByText("Pet 11")).toBeInTheDocument();
  expect(findMatchPets).toHaveBeenLastCalledWith({ forPetUid: "m1", pageNo: 2, pageSize: 10 });
  expect(screen.getAllByText("Pet 10")).toHaveLength(1);
  expect(screen.queryByText("Loading more pets...")).toBeNull();
});

it("a failing next page stops paging", async () => {
  findMatchPets.mockImplementation(({ pageNo }) => (pageNo === 1 ? Promise.resolve(page(1, 10)) : Promise.reject(new Error("down"))));
  open();
  await screen.findByText("Pet 1");
  clickNext(7);
  await waitFor(() => expect(findMatchPets).toHaveBeenCalledTimes(2));
  fireEvent.click(screen.getByLabelText("Next pets"));
  expect(findMatchPets).toHaveBeenCalledTimes(2);
});

it("a page that arrives after switching pets is dropped", async () => {
  let finishPage2;
  findMatchPets.mockImplementation(({ forPetUid, pageNo }) => {
    if (forPetUid === "m2") return Promise.resolve([candidate(50)]);
    if (pageNo === 1) return Promise.resolve(page(1, 10));
    return new Promise((resolve) => (finishPage2 = resolve));
  });
  open();
  await screen.findByText("Pet 1");
  clickNext(6);
  await waitFor(() => expect(finishPage2).toBeDefined());
  fireEvent.change(screen.getByLabelText("Matching as"), { target: { value: "m2" } });
  expect(await screen.findByText("Pet 50")).toBeInTheDocument();
  await act(async () => finishPage2([candidate(11)]));
  expect(screen.queryByText("Pet 11")).toBeNull();
  expect(findMatchPets).toHaveBeenCalledTimes(3); // m1 p1, m1 p2, m2 p1 — never m2 page 2 before its page 1
});

it("removing cards near the end pulls the carousel back", async () => {
  markNotInterested.mockResolvedValue({});
  open();
  await screen.findByText("Pet 1");
  fireEvent.click(screen.getByLabelText("Next pets"));
  expect(trackOffset()).toBe("translateX(-50%)");
  fireEvent.click(screen.getByLabelText("Not interested in Pet 3"));
  await waitFor(() => expect(trackOffset()).toBe("translateX(-0%)"));
});

it("no pets of my own: prompt to add one", async () => {
  getPets.mockResolvedValue([]);
  open();
  fireEvent.click(await screen.findByText("Add your pet"));
  expect(currentLocation()).toBe("/add-pet/capture");
  expect(findMatchPets).not.toHaveBeenCalled();
});

it("my pets failing to load is reported", async () => {
  getPets.mockRejectedValue(new Error("down"));
  open();
  expect(await screen.findByText("Add your pet")).toBeInTheDocument();
  expect(toast.error).toHaveBeenCalledWith("We couldn't load your pets.");
});

it("no suggestions, or suggestions failing, show the empty state", async () => {
  findMatchPets.mockResolvedValueOnce([]);
  open();
  expect(await screen.findByText("No new pets to match right now. Check back soon!")).toBeInTheDocument();
  cleanup();
  findMatchPets.mockRejectedValueOnce(new Error("down"));
  open();
  expect(await screen.findByText("No new pets to match right now. Check back soon!")).toBeInTheDocument();
});

it("links to match requests", async () => {
  open();
  await screen.findByText("Pet 1");
  fireEvent.click(screen.getByText("Match requests"));
  expect(currentLocation()).toBe("/match-making/requests");
});
