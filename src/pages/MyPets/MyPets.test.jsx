import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MyPetsPage } from "./MyPets";
import { useAuth } from "../../contexts/AuthContext";
import { getPets } from "../../utils/Functions/Pets/getPets";
import { getPetById } from "../../utils/Functions/Pets/getPetById";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";
import { StaticMediaBaseUrl } from "../../utils/Constants/Url";

const cdnBase = StaticMediaBaseUrl.endsWith("/") ? StaticMediaBaseUrl : `${StaticMediaBaseUrl}/`;

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("../../utils/Functions/Pets/getPets", () => ({ getPets: jest.fn() }));
jest.mock("../../utils/Functions/Pets/getPetById", () => ({ getPetById: jest.fn() }));

const PLACEHOLDER = "https://via.placeholder.com/400x300?text=No+Image";
const bruno = { uid: "p1", name: "Bruno", breed: "Beagle", location: { city: "Pune", state: "MH" }, availableForAdoption: true, matchingDiscoveryEnabled: true, info: "Loves walks", profilePhoto: "https://img/bruno.jpg" };
const coco = { uid: "p2", name: "", breed: "", location: { city: "Goa" }, info: "null" };
const milo = { uid: "p3", name: "Milo", availableForAdoption: false };

const open = () => renderRoute(<MyPetsPage />, { url: "/my-pets" });
const petName = () => screen.getByRole("heading", { level: 2 }).textContent;
// The card is re-created per pet, so each swipe targets the card currently shown.
const swipe = (fromX, toX) => {
  fireEvent.touchStart(screen.getByRole("heading", { level: 2 }), { changedTouches: [{ clientX: fromX }] });
  fireEvent.touchEnd(screen.getByRole("heading", { level: 2 }), { changedTouches: [{ clientX: toX }] });
};

beforeEach(() => {
  useAuth.mockReturnValue({ currentUser: { uid: "u1" } });
  getPets.mockResolvedValue([bruno, coco, milo]);
  getPetById.mockResolvedValue({ uid: "p2", availableForAdoption: true });
});

it("guests are sent home", () => {
  useAuth.mockReturnValue({ currentUser: null });
  open();
  expect(currentLocation()).toBe("/home");
  expect(getPets).not.toHaveBeenCalled();
});

it("shows the first pet's card with all details", async () => {
  open();
  expect(await screen.findByRole("heading", { name: "Bruno" })).toBeInTheDocument();
  expect(screen.getByText("You have 3 pets")).toBeInTheDocument();
  expect(screen.getByText("Beagle")).toBeInTheDocument();
  expect(screen.getByText("Pune, MH")).toBeInTheDocument();
  expect(screen.getByText("Loves walks")).toBeInTheDocument();
  expect(screen.getByText("Matching Enabled:")).toBeInTheDocument();
  expect(screen.getByRole("img", { name: "Bruno" })).toHaveAttribute("src", "https://img/bruno.jpg");
  expect(getPetById).not.toHaveBeenCalled(); // adoption flag already on the list row
});

it("a raw (private) S3 URL in profilePhoto is rewritten to the CDN, not rendered as-is", async () => {
  getPets.mockResolvedValue([
    { ...bruno, profilePhoto: "https://s3.ap-south-1.amazonaws.com/milo-s3-bucket-25/p1/cover.jpg" },
  ]);
  open();
  const img = await screen.findByRole("img", { name: "Bruno" });
  expect(img.getAttribute("src")).not.toContain("s3.ap-south-1.amazonaws.com");
  expect(img).toHaveAttribute("src", `${cdnBase}p1/cover.jpg`);
});

it("browses with next / previous / indicators, wrapping around", async () => {
  open();
  await screen.findByRole("heading", { name: "Bruno" });
  fireEvent.click(screen.getByRole("button", { name: "Previous pets" }));
  expect(petName()).toBe("Milo");
  fireEvent.click(screen.getByRole("button", { name: "Next pets" }));
  expect(petName()).toBe("Bruno");
  fireEvent.click(screen.getByRole("button", { name: "Go to pet 3" }));
  expect(petName()).toBe("Milo");
  fireEvent.click(screen.getByRole("button", { name: "Next pets" }));
  expect(petName()).toBe("Bruno");
  fireEvent.click(screen.getByRole("button", { name: "Next pets" }));
  expect(petName()).toBe("Unnamed Pet");
  await screen.findByText("Yes"); // coco's adoption flag lookup settles
});

it("a pet without the adoption flag loads it from its full record; placeholders fill gaps", async () => {
  open();
  await screen.findByRole("heading", { name: "Bruno" });
  fireEvent.click(screen.getByRole("button", { name: "Go to pet 2" }));
  expect(screen.getByText("Not specified")).toBeInTheDocument();
  expect(screen.getByText("Goa")).toBeInTheDocument();
  expect(screen.queryByText("null")).toBeNull();
  expect(screen.queryByText("Matching Enabled:")).toBeNull();
  const photo = screen.getByRole("img", { name: "Pet" });
  expect(photo).toHaveAttribute("src", PLACEHOLDER);
  expect(await screen.findByText("Yes")).toBeInTheDocument();
  expect(getPetById).toHaveBeenCalledWith("p2");
});

it("a failed or empty detail lookup leaves the flag unknown", async () => {
  getPetById.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(null);
  getPets.mockResolvedValue([coco]);
  open();
  expect(await screen.findByRole("heading", { name: "Unnamed Pet" })).toBeInTheDocument();
  await waitFor(() => expect(getPetById).toHaveBeenCalledTimes(1));
  expect(screen.getByText("No")).toBeInTheDocument();
});

it("a broken photo falls back to the placeholder", async () => {
  open();
  const photo = await screen.findByRole("img", { name: "Bruno" });
  fireEvent.error(photo);
  expect(photo).toHaveAttribute("src", PLACEHOLDER);
});

it("swipes change pets; short swipes are ignored", async () => {
  open();
  await screen.findByRole("heading", { name: "Bruno" });
  swipe(200, 180);
  expect(petName()).toBe("Bruno");
  swipe(200, 100);
  expect(petName()).toBe("Unnamed Pet");
  await screen.findByText("Yes"); // coco's adoption flag lookup settles
  swipe(100, 200);
  expect(petName()).toBe("Bruno");
});

it("a single pet has no carousel controls and swipes do nothing", async () => {
  getPets.mockResolvedValue([milo]);
  open();
  await screen.findByRole("heading", { name: "Milo" });
  expect(screen.getByText("You have 1 pet")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Next pets" })).toBeNull();
  swipe(200, 0);
  expect(petName()).toBe("Milo");
});

it("opening a card goes to the pet profile", async () => {
  open();
  fireEvent.click(await screen.findByRole("heading", { name: "Bruno" }));
  expect(currentLocation()).toBe("/pet/p1");
});

it("empty list and load failure", async () => {
  getPets.mockResolvedValueOnce([]);
  open();
  expect(await screen.findByText("You don't have any pets yet.")).toBeInTheDocument();
  expect(screen.getByText("No pets found")).toBeInTheDocument();
});

it("a load failure ends the spinner with the empty state", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  getPets.mockRejectedValueOnce(new Error("down"));
  open();
  expect(await screen.findByText("You don't have any pets yet.")).toBeInTheDocument();
});
