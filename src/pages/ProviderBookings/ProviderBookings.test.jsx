import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { ProviderBookings, formatBookingDate } from "./ProviderBookings";
import { useAuth } from "../../contexts/AuthContext";
import { fetchListingBookings, fetchProviderSummary } from "../../utils/Functions/Bookings/providerBookingsApi";
import { manageBookings } from "../../utils/Functions/Bookings/ManageBookings/manageBookings";
import { toast } from "react-toastify";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";
import { containerOf } from "../../testSupport/dom";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), success: jest.fn() } }));
jest.mock("../../utils/Functions/Bookings/ManageBookings/manageBookings", () => ({ manageBookings: jest.fn() }));
jest.mock("../../utils/Functions/Bookings/providerBookingsApi", () => {
  const actual = jest.requireActual("../../utils/Functions/Bookings/providerBookingsApi");
  return { ...actual, fetchProviderSummary: jest.fn(), fetchListingBookings: jest.fn() };
});
jest.mock("../../utils/Functions/Api/apiClient", () => require("../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../../utils/Functions/Api/fetchEntireCollection", () => ({ fetchEntireCollection: jest.fn() }));
jest.mock("../../utils/Functions/Listings/listingsApi", () => ({ fetchMyListings: jest.fn(), listingName: jest.fn() }));

const counts = (over = {}) => ({ total: 0, pending: 0, confirmed: 0, inProgress: 0, completed: 0, cancelled: 0, ...over });
const LISTINGS = [
  { serviceType: "vets", serviceUID: "v1", name: "Happy Paws", counts: counts({ pending: 1, confirmed: 1, total: 2 }) },
  { serviceType: "creches", serviceUID: "c1", name: "Day Inn", counts: counts() },
];
const BOOKINGS = [
  { uid: "b1", serviceUID: "v1", bookingStatus: "CREATED", petName: "Bruno", bookingDate: "10/12/2026", bookingTime: "10:00", serviceCategory: "Checkup", petOwnerContact: "99", petOwnerEmail: "o@x", notes: "Limping", expBillAmount: 500, noOfDays: 2 },
  { uid: "b2", serviceUID: "v1", bookingStatus: "CONFIRMED", petName: "Coco", bookingDate: Date.UTC(2026, 11, 12) },
];

const open = () => renderRoute(<ProviderBookings />, { url: "/provider-bookings" });
const card = (title) => containerOf(screen.getByRole("heading", { name: new RegExp(`^${title}`) }), ".mr-card");

beforeEach(() => {
  useAuth.mockReturnValue({ currentUser: { uid: "u1" } });
  fetchProviderSummary.mockResolvedValue({ listings: LISTINGS, legacy: false });
  fetchListingBookings.mockResolvedValue(BOOKINGS);
});

it("formats epoch and legacy dates", () => {
  expect(formatBookingDate("10/12/2026")).toBe("10/12/2026");
  expect(formatBookingDate(Date.UTC(2026, 11, 12))).toMatch(/2026/);
  expect(formatBookingDate("")).toBe("");
  expect(formatBookingDate(null)).toBe("");
});

it("guests are sent to sign in", () => {
  useAuth.mockReturnValue({ currentUser: null });
  open();
  expect(currentLocation()).toMatch(/^\/home\?signin=1/);
  expect(fetchProviderSummary).not.toHaveBeenCalled();
});

it("no bookable listings → invite to list a business", async () => {
  fetchProviderSummary.mockResolvedValue({ listings: [], legacy: false });
  open();
  fireEvent.click(await screen.findByRole("button", { name: "List your business" }));
  expect(currentLocation()).toBe("/list-your-business");
});

it("summary failure is reported", async () => {
  fetchProviderSummary.mockRejectedValue(new Error(""));
  open();
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("We couldn't load your services."));
  expect(await screen.findByText(/don't have any bookable listings/)).toBeInTheDocument();
});

it("opens the first listing on New bookings with customer details", async () => {
  open();
  expect(await screen.findByRole("heading", { name: "Bruno · 10/12/2026" })).toBeInTheDocument();
  expect(fetchListingBookings).toHaveBeenCalledWith(LISTINGS[0], null);
  expect(screen.getByRole("tab", { name: "Happy Paws · 1 new" })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("tab", { name: "New (1)" })).toHaveAttribute("aria-selected", "true");
  const bruno = card("Bruno");
  expect(within(bruno).getByText("10:00 · Checkup · 2 days")).toBeInTheDocument();
  expect(within(bruno).getByText("Customer: 99 · o@x")).toBeInTheDocument();
  expect(within(bruno).getByText("“Limping”")).toBeInTheDocument();
  expect(within(bruno).getByText("₹500")).toBeInTheDocument();
  expect(within(bruno).getByRole("button", { name: "Confirm" })).toBeInTheDocument();
  expect(within(bruno).getByRole("button", { name: "Decline" })).toBeInTheDocument();
  expect(screen.queryByText(/Coco/)).toBeNull();
});

it("stage tabs filter bookings", async () => {
  open();
  await screen.findByRole("heading", { name: /^Bruno/ });
  fireEvent.click(screen.getByRole("tab", { name: "Confirmed (1)" }));
  expect(screen.getByRole("heading", { name: /^Coco/ })).toBeInTheDocument();
  expect(within(card("Coco")).getByRole("button", { name: "Mark completed" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "Completed (0)" }));
  expect(screen.getByText("No bookings here.")).toBeInTheDocument();
});

it("switching listing reloads its bookings and resets the stage; legacy data is passed through", async () => {
  fetchProviderSummary.mockResolvedValue({ listings: LISTINGS, legacy: true, bookings: BOOKINGS });
  open();
  await screen.findByRole("heading", { name: /^Bruno/ });
  expect(fetchListingBookings).toHaveBeenCalledWith(LISTINGS[0], BOOKINGS);
  fireEvent.click(screen.getByRole("tab", { name: "Confirmed (1)" }));
  fetchListingBookings.mockResolvedValue([]);
  fireEvent.click(screen.getByRole("tab", { name: "Day Inn" }));
  expect(await screen.findByText("No bookings here.")).toBeInTheDocument();
  expect(fetchListingBookings).toHaveBeenLastCalledWith(LISTINGS[1], BOOKINGS);
  expect(screen.getByRole("tab", { name: "New (0)" })).toHaveAttribute("aria-selected", "true");
});

it("an action updates the booking, then reloads counts and the list", async () => {
  manageBookings.mockResolvedValue({});
  open();
  await screen.findByRole("heading", { name: /^Bruno/ });
  fetchProviderSummary.mockResolvedValue({ listings: [{ ...LISTINGS[0], counts: counts({ confirmed: 2 }) }, LISTINGS[1]], legacy: false });
  fetchListingBookings.mockResolvedValue([{ ...BOOKINGS[0], bookingStatus: "CONFIRMED" }, BOOKINGS[1]]);
  fireEvent.click(within(card("Bruno")).getByRole("button", { name: "Confirm" }));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Booking confirm."));
  expect(manageBookings).toHaveBeenCalledWith("CONFIRMED", "b1");
  expect(await screen.findByText("No bookings here.")).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "Confirmed (2)" })).toBeInTheDocument();
});

it("action and list failures are reported", async () => {
  manageBookings.mockRejectedValue(new Error("Invalid transition"));
  open();
  await screen.findByRole("heading", { name: /^Bruno/ });
  fireEvent.click(within(card("Bruno")).getByRole("button", { name: "Decline" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Invalid transition"));
  fetchListingBookings.mockRejectedValue(new Error("List down"));
  fireEvent.click(screen.getByRole("tab", { name: "Day Inn" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("List down"));
  expect(await screen.findByText("No bookings here.")).toBeInTheDocument();
});
