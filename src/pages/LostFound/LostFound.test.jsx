import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { LostFoundPage } from "./LostFound";
import { useAuth } from "../../contexts/AuthContext";
import { fetchLostAndFoundBrowse, searchLostAndFoundReports } from "../../utils/Functions/LostFound/lostAndFoundApi";
import { toast } from "react-toastify";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";
import { containerOf } from "../../testSupport/dom";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("../../components/PetLookupDatalists", () => ({ PetLookupDatalists: () => null, PET_TYPE_LIST_ID: "types", PET_BREED_LIST_ID: "breeds" }));
jest.mock("./LostFoundPetPhoto", () => ({ LostFoundPetPhoto: ({ alt }) => <img alt={alt} /> }));
jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("../../utils/Functions/Others/resolveS3Url", () => ({ resolveS3UrlForDisplay: (u) => u, parseAwsS3HttpUrlToObjectKey: () => "" }));
jest.mock("../../utils/Functions/LostFound/lostAndFoundApi", () => ({ fetchLostAndFoundBrowse: jest.fn(), searchLostAndFoundReports: jest.fn() }));

const REPORTS = [
  { uid: "l1", status: "LOST", name: "Bruno", petType: "DOG", breed: "Labrador", color: "Brown", gender: "male", location: { city: "Pune", lat: 18.5, long: 73.8 }, description: "Red collar", contactDetails: "9876543210", phoneContactAllowed: true },
  { uid: "f1", status: "FOUND", name: "", breed: "Persian", petType: "CAT", location: { city: "Goa" } },
  { uid: "r1", status: "REUNITED", name: "Kitty", reunionStory: { message: "Back home!" } },
  { uid: "x1", status: "RESOLVED", name: "Closed one" },
];

const open = () => renderRoute(<LostFoundPage />, { url: "/lost-found" });
const card = (title) => containerOf(screen.getByRole("heading", { name: title }), ".lf-card-v2");
const lastQuery = () => fetchLostAndFoundBrowse.mock.calls[fetchLostAndFoundBrowse.mock.calls.length - 1];

beforeEach(() => {
  useAuth.mockReturnValue({ currentUser: { uid: "u1" } });
  fetchLostAndFoundBrowse.mockResolvedValue({ items: REPORTS, hasMore: false });
  searchLostAndFoundReports.mockResolvedValue([]);
  delete navigator.geolocation;
});

it("lists active reports, hides resolved ones and shows reunited stories separately", async () => {
  open();
  expect(await screen.findByRole("heading", { name: "Bruno" })).toBeInTheDocument();
  expect(lastQuery()).toEqual([{ pageNo: 0, pageSize: 20 }, { signedIn: true }]);
  expect(screen.getByRole("heading", { name: "Persian" })).toBeInTheDocument(); // no name → breed
  expect(screen.queryByText("Closed one")).toBeNull();
  const reunited = screen.getByRole("region", { name: "Reunited pets" });
  expect(within(reunited).getByRole("heading", { name: "Kitty" })).toBeInTheDocument();
  expect(within(card("Bruno")).getByText("🔴 LOST")).toBeInTheDocument();
  expect(within(card("Persian")).getByText("🟢 FOUND")).toBeInTheDocument();
  expect(within(card("Bruno")).getByText("📍 Pune")).toBeInTheDocument();
});

it("card actions navigate to details, sightings and stories", async () => {
  open();
  await screen.findByRole("heading", { name: "Bruno" });
  fireEvent.click(within(card("Bruno")).getByRole("button", { name: "👀 I saw this pet" }));
  expect(currentLocation()).toBe("/lost-found/l1/sighting");
});

it("open full report / view story", async () => {
  open();
  await screen.findByRole("heading", { name: "Persian" });
  fireEvent.click(within(card("Persian")).getByRole("button", { name: "View details" }));
  expect(currentLocation()).toBe("/lost-found/f1");
});

it("signed-in members see the reporter's shared contact; no contact → info", async () => {
  open();
  await screen.findByRole("heading", { name: "Bruno" });
  fireEvent.click(within(card("Bruno")).getByRole("button", { name: "💬 Contact" }));
  const modal = screen.getByRole("dialog", { name: "Reporter contact" });
  expect(within(modal).getByText("9876543210")).toBeInTheDocument();
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(within(card("Persian")).getByRole("button", { name: "💬 Contact" }));
  expect(toast.info).toHaveBeenCalledWith("This reporter has not shared contact details (or none are visible).");
});

it("guests are asked to sign in before contacting, and come back to the report", async () => {
  useAuth.mockReturnValue({ currentUser: null });
  open();
  await screen.findByRole("heading", { name: "Bruno" });
  expect(lastQuery()[1]).toEqual({ signedIn: false });
  expect(screen.queryByRole("button", { name: "Requests for my found pets" })).toBeNull();
  fireEvent.click(within(card("Bruno")).getByRole("button", { name: "💬 Contact" }));
  expect(currentLocation()).toBe("/home?signin=1&next=%2Flost-found%2Fl1");
});

it("guests: no contact → sign in too", async () => {
  useAuth.mockReturnValue({ currentUser: null });
  open();
  await screen.findByRole("heading", { name: "Persian" });
  fireEvent.click(within(card("Persian")).getByRole("button", { name: "💬 Contact" }));
  expect(currentLocation()).toBe("/home?signin=1&next=%2Flost-found%2Ff1");
});

it("report buttons and claims link", async () => {
  open();
  await screen.findByRole("heading", { name: "Bruno" });
  fireEvent.click(screen.getByRole("button", { name: "Report found pet" }));
  expect(currentLocation()).toBe("/lost-found/report?mode=found");
});

it("claims link for members", async () => {
  open();
  fireEvent.click(await screen.findByRole("button", { name: "Requests for my found pets" }));
  expect(currentLocation()).toBe("/lost-found/match-requests");
});

it("search: members also use server search on page 1 (failures ignored); results merged", async () => {
  searchLostAndFoundReports.mockResolvedValue([{ uid: "s1", status: "LOST", name: "Search hit", _fromSearch: true }]);
  open();
  await screen.findByRole("heading", { name: "Bruno" });
  fireEvent.change(screen.getByLabelText("Search reports"), { target: { value: "labrador" } });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  expect(await screen.findByRole("heading", { name: "Search hit" })).toBeInTheDocument();
  expect(searchLostAndFoundReports).toHaveBeenCalledWith({ query: "labrador", status: "ALL" });
  expect(screen.getByRole("heading", { name: "Bruno" })).toBeInTheDocument(); // matches breed
  expect(screen.queryByRole("heading", { name: "Persian" })).toBeNull();

  searchLostAndFoundReports.mockRejectedValue(new Error("index down"));
  fireEvent.change(screen.getByLabelText("Search reports"), { target: { value: "persian" } });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  expect(await screen.findByRole("heading", { name: "Persian" })).toBeInTheDocument();
});

it("guests filter text on the page only", async () => {
  useAuth.mockReturnValue({ currentUser: null });
  open();
  await screen.findByRole("heading", { name: "Bruno" });
  fireEvent.change(screen.getByLabelText("Search reports"), { target: { value: "goa" } });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  expect(await screen.findByRole("heading", { name: "Persian" })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Bruno" })).toBeNull();
  expect(searchLostAndFoundReports).not.toHaveBeenCalled();
});

it("filters build the query; clear resets everything", async () => {
  open();
  await screen.findByRole("heading", { name: "Bruno" });
  fireEvent.click(screen.getByRole("button", { name: "Filters" }));
  fireEvent.change(screen.getByLabelText("Status"), { target: { value: "LOST" } });
  fireEvent.change(screen.getByLabelText("Gender"), { target: { value: "male" } });
  fireEvent.change(screen.getByLabelText("Pet type"), { target: { value: " dog " } });
  fireEvent.change(screen.getByLabelText("Breed"), { target: { value: "lab" } });
  fireEvent.change(screen.getByLabelText("Color"), { target: { value: "brown" } });
  fireEvent.change(screen.getByLabelText("Country"), { target: { value: "India" } });
  fireEvent.change(screen.getByLabelText("State"), { target: { value: "MH" } });
  fireEvent.change(screen.getByLabelText("City"), { target: { value: "Pune" } });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  await waitFor(() => expect(lastQuery()[0]).toEqual({ pageNo: 0, pageSize: 20, status: "LOST", gender: "male", petType: "dog", breed: "lab", color: "brown", country: "India", state: "MH", city: "Pune" }));
  fireEvent.click(screen.getByRole("button", { name: "Clear" }));
  await waitFor(() => expect(lastQuery()[0]).toEqual({ pageNo: 0, pageSize: 20 }));
  expect(screen.queryByLabelText("Status")).toBeNull();
});

it("REUNITED filter shows reunited reports in the grid", async () => {
  open();
  await screen.findByRole("heading", { name: "Bruno" });
  fireEvent.click(screen.getByRole("button", { name: "Filters" }));
  fireEvent.change(screen.getByLabelText("Status"), { target: { value: "REUNITED" } });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  expect(await screen.findByText("🟣 REUNITED")).toBeInTheDocument();
  expect(card("Kitty")).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Bruno" })).toBeNull();
  expect(screen.queryByRole("region", { name: "Reunited pets" })).toBeNull();
});

it("radius needs the user's location", async () => {
  open();
  await screen.findByRole("heading", { name: "Bruno" });
  fireEvent.click(screen.getByRole("button", { name: "Filters" }));
  fireEvent.change(screen.getByLabelText("Radius"), { target: { value: "5" } });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  expect(toast.warning).toHaveBeenCalledWith("Location is required for radius search.");
});

it("radius search sends coordinates and cards show distances", async () => {
  navigator.geolocation = { getCurrentPosition: (ok) => ok({ coords: { latitude: 18.5, longitude: 73.9 } }) };
  open();
  await screen.findByRole("heading", { name: "Bruno" });
  expect(within(card("Bruno")).getByText(/📏 \d+\.\d km/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Filters" }));
  fireEvent.change(screen.getByLabelText("Radius"), { target: { value: "5" } });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  await waitFor(() => expect(lastQuery()[0]).toMatchObject({ radius: "5", lat: 18.5, long: 73.9 }));
});

it("pagination", async () => {
  fetchLostAndFoundBrowse.mockResolvedValue({ items: REPORTS, hasMore: true });
  open();
  await screen.findByRole("heading", { name: "Bruno" });
  expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await waitFor(() => expect(lastQuery()[0].pageNo).toBe(1));
  expect(await screen.findByText("Page 2")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Previous" }));
  await waitFor(() => expect(lastQuery()[0].pageNo).toBe(0));
});

it("empty and failing loads", async () => {
  fetchLostAndFoundBrowse.mockResolvedValueOnce({ items: [], hasMore: false });
  open();
  expect(await screen.findByText("No matching reports found.")).toBeInTheDocument();
  fetchLostAndFoundBrowse.mockRejectedValueOnce(new Error("Browse down"));
  fireEvent.click(screen.getByRole("button", { name: "Clear" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Browse down"));
});

it("only resolved/reunited rows → grid empty message with the stories below", async () => {
  fetchLostAndFoundBrowse.mockResolvedValue({ items: [REPORTS[2], REPORTS[3]], hasMore: false });
  open();
  expect(await screen.findByText("No matching reports found.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "View story" }));
  expect(currentLocation()).toBe("/lost-found/r1");
});
