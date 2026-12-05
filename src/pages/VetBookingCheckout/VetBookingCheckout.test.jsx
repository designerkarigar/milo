import React from "react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { VetBookingCheckoutPage } from "./VetBookingCheckout";
import { useAuth } from "../../contexts/AuthContext";
import { createVetBooking } from "../../utils/Functions/Bookings/createVetBooking";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";
import { dateInput, ddmmyyyy, nextWeekday } from "../../testSupport/dates";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("../../utils/Functions/Bookings/createVetBooking", () => ({ createVetBooking: jest.fn() }));

const vet = {
  uid: "v1", name: "Dr. Rao", clinicName: "Paws Clinic", location: { city: "Pune" }, consultationFee: 500, daysOfOperation: ["Tuesday", "Thursday"],
  availableHours: [{ from: "09:00", to: "11:30" }, { from: "2:00 PM", to: "4:00 pm" }, { from: "12:00 AM", to: "13:00" }, { from: "", to: "12:00" }, { from: "noon", to: "1pm" }, { from: "25:00", to: "26:00" }, { from: "13:00 PM", to: "14:00" }],
};
const open = (state = { vet }) => renderRoute(<VetBookingCheckoutPage />, { url: { pathname: "/vet-booking-checkout", state }, path: "/vet-booking-checkout" });
const date = () => screen.getByLabelText("Appointment Date");
const slot = () => screen.getByLabelText("Time Slot");
const confirm = () => screen.getByRole("button", { name: /Confirm Booking|Processing/ });
const tuesday = nextWeekday(2, 2);
const monday = nextWeekday(1, 2);

beforeEach(() => useAuth.mockReturnValue({ currentUser: { uid: "u1" } }));

it("guests and visits without a vet go back to the vets list", () => {
  useAuth.mockReturnValue({ currentUser: null });
  open();
  expect(currentLocation()).toBe("/vets");
});

it("a visit without a vet goes back to the list", () => {
  open(null);
  expect(currentLocation()).toBe("/vets");
});

it("shows the vet, builds hourly slots from the opening hours and books one", async () => {
  createVetBooking.mockResolvedValue({});
  open();
  expect(screen.getByRole("heading", { name: "Dr. Rao" })).toBeInTheDocument();
  expect(screen.getByText("Paws Clinic")).toBeInTheDocument();
  expect(screen.getByText(/09:00 - 11:30, 2:00 PM - 4:00 pm/)).toBeInTheDocument();
  expect(screen.queryByLabelText("Time Slot")).toBeNull();

  fireEvent.change(date(), { target: { value: dateInput(tuesday) } });
  // Whole hours only; 12-hour times are understood ("12:00 AM" is midnight); blank, wordy and impossible times
  // ("25:00", "13:00 PM") are skipped.
  expect(Array.from(slot().options).map((o) => o.textContent)).toEqual([
    "Select a time slot",
    "09:00 - 10:00", "10:00 - 11:00",
    "14:00 - 15:00", "15:00 - 16:00",
    ...Array.from({ length: 13 }, (_, h) => `${String(h).padStart(2, "0")}:00 - ${String(h + 1).padStart(2, "0")}:00`),
  ]);
  expect(confirm()).toBeDisabled();

  fireEvent.change(slot(), { target: { value: "10:00 - 11:00" } });
  expect(screen.getByText("Booking Summary")).toBeInTheDocument();
  expect(screen.getByText("₹500.00")).toBeInTheDocument();
  fireEvent.click(confirm());
  expect(await screen.findByRole("heading", { name: "Booking Successful!" })).toBeInTheDocument();
  expect(createVetBooking).toHaveBeenCalledWith({ serviceUID: "v1", bookingDate: ddmmyyyy(tuesday), bookingTime: "10:00", expBillAmount: 500, timezone: expect.any(String) });
});

it("returns to the vets list two seconds after booking", async () => {
  jest.useFakeTimers();
  try {
    createVetBooking.mockResolvedValue({});
    open();
    fireEvent.change(date(), { target: { value: dateInput(tuesday) } });
    fireEvent.change(slot(), { target: { value: "09:00 - 10:00" } });
    fireEvent.click(confirm());
    await screen.findByRole("heading", { name: "Booking Successful!" });
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(currentLocation()).toBe("/vets");
  } finally {
    jest.useRealTimers();
  }
});

it("date rules: future days only, on the vet's working days; changing the date clears the slot", () => {
  open();
  const today = new Date();
  fireEvent.change(date(), { target: { value: dateInput(today) } });
  expect(screen.getByText("Date must be in the future")).toBeInTheDocument();
  fireEvent.change(date(), { target: { value: dateInput(monday) } });
  expect(screen.getByText("Selected date is not available. Available days: Tuesday, Thursday")).toBeInTheDocument();
  expect(date()).toHaveValue("");

  fireEvent.change(date(), { target: { value: dateInput(tuesday) } });
  fireEvent.change(slot(), { target: { value: "09:00 - 10:00" } });
  fireEvent.change(date(), { target: { value: dateInput(nextWeekday(4, 2)) } });
  expect(slot()).toHaveValue("");
  expect(screen.queryByText("Booking Summary")).toBeNull();
});

it("a vet without opening hours has no slots to offer", () => {
  open({ vet: { uid: "v2", daysOfOperation: ["Tuesday"], location: { address: "MG Road" } } });
  expect(screen.getByRole("heading", { name: "Vet" })).toBeInTheDocument();
  expect(screen.getByText("MG Road")).toBeInTheDocument();
  expect(screen.getByText("₹0")).toBeInTheDocument();
  fireEvent.change(date(), { target: { value: dateInput(tuesday) } });
  expect(screen.getByText(/No time slots available for the selected date/)).toBeInTheDocument();
});

it("a vet with no fee is booked at ₹0", () => {
  open({ vet: { ...vet, consultationFee: undefined } });
  fireEvent.change(date(), { target: { value: dateInput(tuesday) } });
  fireEvent.change(slot(), { target: { value: "09:00 - 10:00" } });
  expect(screen.getByText("₹0.00")).toBeInTheDocument();
});

it("a failed booking shows the error and allows a retry", async () => {
  createVetBooking.mockRejectedValueOnce(new Error("Slot taken")).mockRejectedValueOnce(new Error(""));
  open();
  fireEvent.change(date(), { target: { value: dateInput(tuesday) } });
  fireEvent.change(slot(), { target: { value: "09:00 - 10:00" } });
  fireEvent.click(confirm());
  expect(await screen.findByText("Slot taken")).toBeInTheDocument();
  fireEvent.click(confirm());
  expect(await screen.findByText("Failed to create booking. Please try again.")).toBeInTheDocument();
  await waitFor(() => expect(confirm()).toBeEnabled());
});

it("cancel goes back to the vets list", () => {
  open();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(currentLocation()).toBe("/vets");
});
