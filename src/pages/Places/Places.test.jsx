import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Places } from "./Places";
import { PlaceDetailModal, contactLines } from "./PlaceDetailModal";
import { useAuth } from "../../contexts/AuthContext";
import { fetchPlaces, searchPlaces } from "../../utils/Functions/places/placesApi";
import { getCurrentCoordinates } from "../../utils/Functions/Others/getCurrentCoordinates";
import { toast } from "react-toastify";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("react-toastify", () => ({ toast: { error: jest.fn() } }));
jest.mock("../../components/EntityReviews", () => ({ serviceType, serviceUID }) => <p>{`Reviews for ${serviceType}/${serviceUID}`}</p>);
jest.mock("../../components/SafeImage/SafeImage", () => ({ SafeImage: ({ src }) => (src ? <img src={src} alt="" /> : null) }));
jest.mock("../../utils/Functions/Others/resolveS3Url", () => ({ resolveS3Url: (u) => (u ? `signed:${u}` : "") }));
jest.mock("../../utils/Functions/Others/getCurrentCoordinates", () => ({ getCurrentCoordinates: jest.fn() }));
jest.mock("../../utils/Functions/Api/apiClient", () => require("../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../../utils/Functions/places/placesApi", () => ({ ...jest.requireActual("../../utils/Functions/places/placesApi"), fetchPlaces: jest.fn(), searchPlaces: jest.fn() }));

const place = (uid, over = {}) => ({ uid, name: `Place ${uid}`, placeType: "CAFE", petPolicy: "WELCOME", location: { city: "Pune", state: "MH" }, ...over });
const page = (n, from = 0) => Array.from({ length: n }, (_, i) => place(`p${from + i}`));
const open = () => renderRoute(<Places />, { url: "/places" });
const names = () => screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
const search = () => fireEvent.click(screen.getByRole("button", { name: "Search" }));

beforeEach(() => {
  useAuth.mockReturnValue({ currentUser: { uid: "u1" } });
  fetchPlaces.mockResolvedValue([place("a", { profilePhoto: "cafe.jpg" }), place("b", { placeType: "custom_type", petPolicy: "", name: "", location: {}, status: "PENDING_REVIEW" })]);
  searchPlaces.mockResolvedValue([]);
});

it("guests are sent to sign in", () => {
  useAuth.mockReturnValue({ currentUser: null });
  open();
  expect(currentLocation()).toMatch(/^\/home\?signin=1/);
  expect(fetchPlaces).not.toHaveBeenCalled();
});

it("lists places with type, area, policy and review state", async () => {
  open();
  expect(await screen.findByRole("heading", { name: "Place a" })).toBeInTheDocument();
  expect(fetchPlaces).toHaveBeenCalledWith({ placeType: "", petPolicy: "", city: "", pageNo: 0, pageSize: 24 });
  // Labels also appear as filter <option>s, so look in the cards.
  expect(screen.getByText("Café", { selector: "span" })).toBeInTheDocument();
  expect(screen.getByText("Pune, MH")).toBeInTheDocument();
  expect(screen.getByText("All pets welcome", { selector: "span" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Unnamed place" })).toBeInTheDocument();
  expect(screen.getByText("custom_type")).toBeInTheDocument();
  expect(screen.getByText("Awaiting review")).toBeInTheDocument();
  expect(screen.getByRole("img")).toHaveAttribute("src", "signed:cafe.jpg");
  expect(screen.queryByRole("button", { name: "Next" })).toBeNull(); // fewer than a page
});

it("filters by type, policy and city; text search merges full-text hits on page 1", async () => {
  fetchPlaces.mockResolvedValue([place("a", { name: "Bark Cafe" }), place("b", { name: "Other" })]);
  searchPlaces.mockResolvedValue([place("b", { _fromSearch: true }), place("s1", { name: "Hit from search", _fromSearch: true })]);
  open();
  await screen.findByRole("heading", { name: "Bark Cafe" });
  fireEvent.change(screen.getByLabelText("Search", { selector: "input" }), { target: { value: "bark" } });
  fireEvent.change(screen.getByLabelText("Type"), { target: { value: "CAFE" } });
  fireEvent.change(screen.getByLabelText("Pet policy"), { target: { value: "LEASHED_ONLY" } });
  fireEvent.change(screen.getByLabelText("City"), { target: { value: "Pune" } });
  search();
  await waitFor(() => expect(names()).toEqual(["Bark Cafe", "Hit from search"]));
  expect(fetchPlaces).toHaveBeenLastCalledWith({ placeType: "CAFE", petPolicy: "LEASHED_ONLY", city: "Pune", pageNo: 0, pageSize: 24 });
  expect(searchPlaces).toHaveBeenCalledWith({ query: "bark", placeType: "CAFE", petPolicy: "LEASHED_ONLY" });
});

it("one-letter text filters locally without a full-text search; a failing search still shows the directory", async () => {
  searchPlaces.mockRejectedValue(new Error("search down"));
  open();
  await screen.findByRole("heading", { name: "Place a" });
  fireEvent.change(screen.getByLabelText("Search", { selector: "input" }), { target: { value: "_" } }); // only in place b's type, "custom_type"
  search();
  await waitFor(() => expect(names()).toEqual(["Unnamed place"]));
  expect(searchPlaces).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText("Search", { selector: "input" }), { target: { value: "place a" } });
  search();
  await waitFor(() => expect(searchPlaces).toHaveBeenCalled());
  expect(await screen.findByRole("heading", { name: "Place a" })).toBeInTheDocument();
  expect(toast.error).not.toHaveBeenCalled();
});

it("pages through full pages of results", async () => {
  fetchPlaces.mockImplementation(({ pageNo }) => Promise.resolve(pageNo === 0 ? page(24) : page(3, 24)));
  open();
  await screen.findByRole("heading", { name: "Place p0" });
  expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(await screen.findByRole("heading", { name: "Place p24" })).toBeInTheDocument();
  expect(fetchPlaces).toHaveBeenLastCalledWith(expect.objectContaining({ pageNo: 1 }));
  expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Previous" }));
  expect(await screen.findByRole("heading", { name: "Place p0" })).toBeInTheDocument();
});

it("near me searches within 10 km; tapping again turns it off; clear resets everything", async () => {
  getCurrentCoordinates.mockResolvedValue({ lat: 18.5, long: 73.8 });
  open();
  await screen.findByRole("heading", { name: "Place a" });
  fireEvent.click(screen.getByRole("button", { name: "Near me" }));
  expect(await screen.findByRole("button", { name: "✓ Near me (10 km)" })).toHaveAttribute("aria-pressed", "true");
  await waitFor(() => expect(fetchPlaces).toHaveBeenLastCalledWith(expect.objectContaining({ lat: 18.5, long: 73.8, radius: 10000 })));

  fireEvent.change(screen.getByLabelText("Search", { selector: "input" }), { target: { value: "dog park" } });
  search();
  await waitFor(() => expect(searchPlaces).toHaveBeenLastCalledWith(expect.objectContaining({ query: "dog park", lat: 18.5, long: 73.8 })));

  fireEvent.click(screen.getByRole("button", { name: "✓ Near me (10 km)" }));
  await waitFor(() => expect(fetchPlaces).toHaveBeenLastCalledWith(expect.not.objectContaining({ lat: expect.anything() })));

  fireEvent.click(screen.getByRole("button", { name: "Clear" }));
  expect(screen.getByLabelText("Search", { selector: "input" })).toHaveValue("");
  await waitFor(() => expect(fetchPlaces).toHaveBeenLastCalledWith({ placeType: "", petPolicy: "", city: "", pageNo: 0, pageSize: 24 }));
});

it("near me reports location errors", async () => {
  getCurrentCoordinates.mockRejectedValue(new Error("Location permission denied."));
  open();
  await screen.findByRole("heading", { name: "Place a" });
  fireEvent.click(screen.getByRole("button", { name: "Near me" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Location permission denied."));
  expect(screen.getByRole("button", { name: "Near me" })).toBeEnabled();
});

it("empty and failing directories", async () => {
  fetchPlaces.mockResolvedValueOnce([]);
  open();
  expect(await screen.findByText("No places match yet. Try a wider search.")).toBeInTheDocument();
  cleanup();
  fetchPlaces.mockRejectedValueOnce(new Error("down"));
  open();
  expect(await screen.findByText("No places match yet. Try a wider search.")).toBeInTheDocument();
  expect(toast.error).toHaveBeenCalledWith("We couldn't load places.");
});

it("opens a place's details and closes them", async () => {
  open();
  fireEvent.click(await screen.findByRole("heading", { name: "Place a" }));
  expect(screen.getByRole("dialog", { name: "Place a" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.queryByRole("dialog")).toBeNull();
});

describe("place details", () => {
  const show = (p, onClose = jest.fn()) => {
    render(<PlaceDetailModal place={p} onClose={onClose} />);
    return onClose;
  };

  it("contact lines from a string or an object", () => {
    expect(contactLines("call 123")).toEqual(["call 123"]);
    expect(contactLines({ phone: "123", email: "", website: "x.org" })).toEqual(["Phone: 123", "Website: x.org"]);
    expect(contactLines(null)).toEqual([]);
    expect(contactLines(42)).toEqual([]);
  });

  it("shows everything a visitor needs", () => {
    show({
      uid: "a", name: "Bark Cafe", placeType: "CAFE", description: "Cosy spot", petPolicy: "LEASHED_ONLY", petSizeLimit: "Under 20 kg", petAmenities: ["WATER_BOWLS", "SNACKS"],
      location: { address: "1 Lane", city: "Pune", state: "MH", zip: "411001", country: "India", lat: 18.5, long: 73.8 }, openingHours: { Mon: "9-5", Tue: "closed" },
      contact: { phone: "123" }, website: "https://bark.cafe/", photos: ["front.jpg"],
    });
    const d = within(screen.getByRole("dialog", { name: "Bark Cafe" }));
    expect(d.getByText("Café")).toBeInTheDocument();
    expect(d.getByText("Cosy spot")).toBeInTheDocument();
    expect(d.getByText("Leashed pets only")).toBeInTheDocument();
    expect(d.getByText("Size limit: Under 20 kg")).toBeInTheDocument();
    expect(d.getByText("Water bowls")).toBeInTheDocument();
    expect(d.getByText("SNACKS")).toBeInTheDocument();
    expect(d.getByText("1 Lane, Pune, MH, 411001, India")).toBeInTheDocument();
    expect(d.getByText("Hours: Mon: 9-5, Tue: closed")).toBeInTheDocument();
    expect(d.getByText("Phone: 123")).toBeInTheDocument();
    expect(d.getByRole("link", { name: "Website" })).toHaveAttribute("href", "https://bark.cafe/");
    expect(d.getByRole("link", { name: "Open in Google Maps" })).toHaveAttribute("href", "https://www.google.com/maps/search/?api=1&query=18.5,73.8");
    expect(d.getByRole("img")).toHaveAttribute("src", "signed:front.jpg");
    expect(d.getByText("Reviews for places/a")).toBeInTheDocument();
  });

  it("sparse places: defaults, multi-line hours, address-only map link, unsafe websites hidden", () => {
    show({ petFriendly: true, location: { city: "Goa" }, openingHours: "Mon 9-5\nTue 9-1", website: "javascript:alert(1)" }); // eslint-disable-line no-script-url
    const d = within(screen.getByRole("dialog", { name: "Pet-friendly place" }));
    expect(d.getByText("Pet friendly")).toBeInTheDocument();
    expect(d.getByText(/Hours:\s+Mon 9-5\s+Tue 9-1/)).toBeInTheDocument();
    expect(d.queryByRole("link", { name: "Website" })).toBeNull();
    expect(d.getByRole("link", { name: "Open in Google Maps" })).toHaveAttribute("href", "https://www.google.com/maps/search/?api=1&query=Goa");
    expect(d.queryByText(/Reviews for/)).toBeNull();
    cleanup();

    show({ name: "Nowhere", website: "not a url" });
    const n = within(screen.getByRole("dialog", { name: "Nowhere" }));
    expect(n.getByText("Ask the venue")).toBeInTheDocument();
    expect(n.queryByRole("link")).toBeNull();
  });

  it("Escape and the backdrop close it; other keys and clicks inside don't", () => {
    const onClose = show({ uid: "a", name: "Bark Cafe" });
    fireEvent.keyDown(window, { key: "a" });
    fireEvent.click(screen.getByRole("dialog"));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByRole("presentation"));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("renders nothing without a place", () => {
    show(null);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
