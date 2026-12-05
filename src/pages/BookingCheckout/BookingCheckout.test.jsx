import React from "react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { BookingCheckoutPage } from "./BookingCheckout";
import { useAuth } from "../../contexts/AuthContext";
import { createCrecheBooking } from "../../utils/Functions/Bookings/createCrecheBooking";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";
import { dateInput, ddmmyyyy, nextWeekday } from "../../testSupport/dates";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("../../utils/Functions/Bookings/createCrecheBooking", () => ({ createCrecheBooking: jest.fn() }));

const creche = { uid: "c1", crecheName: "Happy Paws", ownerName: "Asha", location: { city: "Pune" }, pricingPerHour: 50, daysOfOperation: ["Monday", "Wednesday", "Friday", "Funday"] };
const open = (state = { creche }) => renderRoute(<BookingCheckoutPage />, { url: { pathname: "/booking-checkout", state }, path: "/booking-checkout" });
const from = () => screen.getByLabelText("From Date");
const to = () => screen.getByLabelText("To Date");
const confirm = () => screen.getByRole("button", { name: /Confirm Booking|Processing/ });

// A Monday at least a week out, and the Friday / next Monday after it.
const monday = nextWeekday(1, 7);
const friday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 4);
const nextMonday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7);
const tuesday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 1);
const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - 1); // still in the future

beforeEach(() => useAuth.mockReturnValue({ currentUser: { uid: "u1" } }));

it("guests and visits without a daycare go back to the daycare list", () => {
  useAuth.mockReturnValue({ currentUser: null });
  open();
  expect(currentLocation()).toBe("/daycare");
});

it("a visit without a daycare in the navigation state goes back to the list", () => {
  open(null);
  expect(currentLocation()).toBe("/daycare");
});

it("shows the daycare and books the operating days in the range", async () => {
  createCrecheBooking.mockResolvedValue({});
  open();
  expect(screen.getByRole("heading", { name: "Happy Paws" })).toBeInTheDocument();
  expect(screen.getByText("₹50/hr")).toBeInTheDocument();
  expect(to()).toBeDisabled();
  expect(confirm()).toBeDisabled();

  fireEvent.change(from(), { target: { value: dateInput(monday) } });
  expect(to()).toBeEnabled();
  expect(to()).toHaveAttribute("min", dateInput(monday)); // same day allowed (1-day booking)
  fireEvent.change(to(), { target: { value: dateInput(friday) } });

  // Mon, Wed, Fri are open → 3 days × 8h × ₹50.
  expect(screen.getByText("3 day(s)")).toBeInTheDocument();
  expect(screen.getByText("₹1200.00")).toBeInTheDocument();

  fireEvent.click(confirm());
  expect(await screen.findByRole("heading", { name: "Booking Successful!" })).toBeInTheDocument();
  expect(createCrecheBooking).toHaveBeenCalledWith(
    expect.objectContaining({ serviceUID: "c1", fromDate: ddmmyyyy(monday), toDate: ddmmyyyy(friday), noOfDays: 3, expBillAmount: 1200, timezone: expect.any(String) })
  );
  const [{ bookingDate, bookingTime }] = createCrecheBooking.mock.calls[0];
  expect(bookingDate).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
  expect(bookingTime).toMatch(/^\d{2}:\d{2}:\d{2}$/);
});

it("returns to the daycare list two seconds after a successful booking", async () => {
  jest.useFakeTimers();
  try {
    createCrecheBooking.mockResolvedValue({});
    open();
    fireEvent.change(from(), { target: { value: dateInput(monday) } });
    fireEvent.change(to(), { target: { value: dateInput(friday) } });
    fireEvent.click(confirm());
    await screen.findByRole("heading", { name: "Booking Successful!" });
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(currentLocation()).toBe("/daycare");
  } finally {
    jest.useRealTimers();
  }
});

it("date rules: no past start, only operating days, end not before start", () => {
  open();
  fireEvent.change(from(), { target: { value: dateInput(nextWeekday(1, -14, true)) } });
  expect(screen.getByText("From date cannot be in the past")).toBeInTheDocument();
  fireEvent.change(from(), { target: { value: dateInput(tuesday) } });
  expect(screen.getByText("Selected date is not available. Available days: Monday, Wednesday, Friday, Funday")).toBeInTheDocument();
  fireEvent.change(from(), { target: { value: "" } });
  expect(from()).toHaveValue("");

  fireEvent.change(from(), { target: { value: dateInput(monday) } });
  expect(screen.queryByText(/not available/)).toBeNull();
  fireEvent.change(to(), { target: { value: dateInput(sunday) } });
  expect(screen.getByText("To date can't be before the from date")).toBeInTheDocument();
  expect(to()).toHaveValue("");
});

it("a same-day booking is one day", async () => {
  createCrecheBooking.mockResolvedValue({});
  open();
  fireEvent.change(from(), { target: { value: dateInput(monday) } });
  fireEvent.change(to(), { target: { value: dateInput(monday) } });
  expect(screen.queryByText(/before the from date/)).toBeNull();
  expect(screen.getByText("1 day(s)")).toBeInTheDocument();
  expect(screen.getByText("₹400.00")).toBeInTheDocument(); // 1 day × 8h × ₹50
  fireEvent.click(confirm());
  expect(await screen.findByRole("heading", { name: "Booking Successful!" })).toBeInTheDocument();
  expect(createCrecheBooking).toHaveBeenCalledWith(
    expect.objectContaining({ fromDate: ddmmyyyy(monday), toDate: ddmmyyyy(monday), noOfDays: 1, expBillAmount: 400 })
  );
});

it("moving the start past the end clears the end date", () => {
  open();
  fireEvent.change(from(), { target: { value: dateInput(monday) } });
  fireEvent.change(to(), { target: { value: dateInput(tuesday) } });
  expect(screen.getByText("1 day(s)")).toBeInTheDocument();
  fireEvent.change(from(), { target: { value: dateInput(nextMonday) } });
  expect(to()).toHaveValue("");
  expect(screen.queryByText("Booking Summary")).toBeNull();
});

// The start must be an operating day, so a range always has ≥ 1 bookable day ("No available days" can't happen).
it("only operating days in the range are charged", () => {
  open({ creche: { ...creche, daysOfOperation: ["Monday"] } });
  fireEvent.change(from(), { target: { value: dateInput(monday) } });
  fireEvent.change(to(), { target: { value: dateInput(tuesday) } });
  expect(screen.getByText("1 day(s)")).toBeInTheDocument();
  expect(screen.getByText("₹400.00")).toBeInTheDocument();
});

it("a failed booking shows the error and keeps the form", async () => {
  createCrecheBooking.mockRejectedValueOnce(new Error("Slot full")).mockRejectedValueOnce(new Error(""));
  open();
  fireEvent.change(from(), { target: { value: dateInput(monday) } });
  fireEvent.change(to(), { target: { value: dateInput(friday) } });
  fireEvent.click(confirm());
  expect(await screen.findByText("Slot full")).toBeInTheDocument();
  fireEvent.click(confirm());
  expect(await screen.findByText("Failed to create booking. Please try again.")).toBeInTheDocument();
  await waitFor(() => expect(confirm()).toBeEnabled());
});

it("sparse daycare records show placeholders", () => {
  open({ creche: { uid: "c2", location: { address: "12 MG Road" } } });
  expect(screen.getByRole("heading", { name: "Daycare" })).toBeInTheDocument();
  expect(screen.getAllByText("N/A")).toHaveLength(2); // owner, available days
  expect(screen.getByText("12 MG Road")).toBeInTheDocument();
  expect(screen.getByText("₹0/hr")).toBeInTheDocument();
});

it("cancel goes back to the list", () => {
  open();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(currentLocation()).toBe("/daycare");
});
