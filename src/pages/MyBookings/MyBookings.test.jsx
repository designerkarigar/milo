import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MyBookingsPage } from "./MyBookings";
import { useAuth } from "../../contexts/AuthContext";
import { getBookings } from "../../utils/Functions/Bookings/getBookings";
import { cancelMyBooking } from "../../utils/Functions/Bookings/bookingSelfService";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";
import { containerOf } from "../../testSupport/dom";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("../../utils/Functions/Bookings/getBookings", () => ({ getBookings: jest.fn() }));
jest.mock("../../utils/Functions/Bookings/ManageBookings/manageBookings", () => ({ manageBookings: jest.fn() }));
jest.mock("../../utils/Functions/Bookings/bookingSelfService", () => ({
  ...jest.requireActual("../../utils/Functions/Bookings/bookingSelfService"),
  cancelMyBooking: jest.fn(),
}));

const open = () => renderRoute(<MyBookingsPage />, { url: "/my-bookings" });
const card = (name) => containerOf(screen.getByRole("heading", { name }), ".booking-card");

const BOOKINGS = [
  { uid: "b1", serviceType: "vets", vetName: "Happy Paws", bookingStatus: "CREATED", petName: "Bruno", bookingDate: "10/12/2099", bookingTime: "10:00", expBillAmount: 500, verified: true },
  { uid: "b2", serviceType: "creches", crecheName: "Day Inn", bookingStatus: "COMPLETED", bookingFrom: "1/12", bookingTo: "3/12", noOfDays: 2, remark: "Bring food" },
  { uid: "b3", serviceType: "services", providerName: "Ravi", serviceCategory: "Dog Walker", bookingStatus: "CONFIRMED", date: "5/12" },
  { uid: "b4", serviceType: "ngo", bookingStatus: "REJECTED" },
  { uid: "b5", serviceType: "other" },
];

beforeEach(() => {
  useAuth.mockReturnValue({ currentUser: { uid: "u1" } });
  getBookings.mockResolvedValue({ items: BOOKINGS, hasMore: false });
  window.confirm = jest.fn(() => true);
  window.scrollTo = jest.fn();
  jest.spyOn(console, "error").mockImplementation(() => {});
});

it("guests go home", () => {
  useAuth.mockReturnValue({ currentUser: null });
  open();
  expect(currentLocation()).toBe("/home");
  expect(getBookings).not.toHaveBeenCalled();
});

it("shows every booking type with its name, dates and details", async () => {
  open();
  expect(await screen.findByRole("heading", { name: "Happy Paws" })).toBeInTheDocument();
  expect(getBookings).toHaveBeenCalledWith(0, 20);
  expect(within(card("Happy Paws")).getByText("✓ Verified by Milo")).toBeInTheDocument();
  expect(within(card("Happy Paws")).getByText("10/12/2099")).toBeInTheDocument();
  expect(within(card("Happy Paws")).getByText("₹500")).toBeInTheDocument();
  expect(within(card("Day Inn")).getByText("1/12 - 3/12")).toBeInTheDocument();
  expect(within(card("Day Inn")).getByText("Bring food")).toBeInTheDocument();
  expect(within(card("Ravi · Dog Walker")).getByText("5/12")).toBeInTheDocument();
  expect(within(card("NGO Service")).getAllByText("N/A")).toHaveLength(2); // no pet name, no date
  expect(within(card("Service")).getByText("CREATED")).toBeInTheDocument();
});

it("cancel only where allowed; confirms first and marks the booking cancelled", async () => {
  cancelMyBooking.mockResolvedValue({});
  open();
  await screen.findByRole("heading", { name: "Happy Paws" });
  expect(within(card("Day Inn")).queryByRole("button", { name: "Cancel booking" })).toBeNull();
  expect(within(card("NGO Service")).queryByRole("button", { name: "Cancel booking" })).toBeNull();

  window.confirm.mockReturnValueOnce(false);
  fireEvent.click(within(card("Happy Paws")).getByRole("button", { name: "Cancel booking" }));
  expect(cancelMyBooking).not.toHaveBeenCalled();

  fireEvent.click(within(card("Happy Paws")).getByRole("button", { name: "Cancel booking" }));
  await waitFor(() => expect(within(card("Happy Paws")).getByText("CANCELED")).toBeInTheDocument());
  expect(cancelMyBooking).toHaveBeenCalledWith("b1");
  expect(within(card("Happy Paws")).queryByRole("button", { name: "Cancel booking" })).toBeNull();
});

it("a failed cancel shows the reason on that booking", async () => {
  cancelMyBooking.mockRejectedValueOnce(new Error("Too late to cancel")).mockRejectedValueOnce(new Error(""));
  open();
  await screen.findByRole("heading", { name: "Happy Paws" });
  fireEvent.click(within(card("Happy Paws")).getByRole("button", { name: "Cancel booking" }));
  expect(await within(card("Happy Paws")).findByRole("alert")).toHaveTextContent("Too late to cancel");
  fireEvent.click(within(card("Happy Paws")).getByRole("button", { name: "Cancel booking" }));
  await waitFor(() => expect(within(card("Happy Paws")).getByRole("alert")).toHaveTextContent("Could not cancel the booking."));
});

it("pages through bookings", async () => {
  getBookings.mockResolvedValueOnce({ items: BOOKINGS, hasMore: true }).mockResolvedValueOnce({ items: [{ uid: "p2", serviceType: "vets", vetName: "Page two vet" }], hasMore: false });
  open();
  await screen.findByRole("heading", { name: "Happy Paws" });
  expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(await screen.findByRole("heading", { name: "Page two vet" })).toBeInTheDocument();
  expect(getBookings).toHaveBeenLastCalledWith(1, 20);
  expect(screen.getByText("Page 2")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  getBookings.mockResolvedValueOnce({ items: BOOKINGS, hasMore: true });
  fireEvent.click(screen.getByRole("button", { name: "Previous" }));
  await waitFor(() => expect(getBookings).toHaveBeenLastCalledWith(0, 20));
});

it("empty and failing loads show the empty state", async () => {
  getBookings.mockResolvedValue({ items: [], hasMore: false });
  open();
  expect(await screen.findByText("No Bookings Found")).toBeInTheDocument();
});

it("load failure", async () => {
  getBookings.mockRejectedValue(new Error("down"));
  open();
  expect(await screen.findByText("No Bookings Found")).toBeInTheDocument();
});
