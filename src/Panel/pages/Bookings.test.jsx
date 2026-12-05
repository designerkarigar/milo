// Admin bookings: the paged all-bookings table, one listing's bookings, and the booking detail (status + verification).
import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { toast } from "react-toastify";
import AllBookings from "./AllBookings";
import AllBookingsTable from "./AllBookingsTable";
import BookingTable from "./BookingTable";
import { getSingleBookings } from "../../utils/Functions/Bookings/getSingleBooking";
import { getAllBookings, getAllBookingsPaginated } from "../../utils/Functions/Bookings/getAllBookings";
import { manageBookings } from "../../utils/Functions/Bookings/ManageBookings/manageBookings";
import { setBookingVerified } from "../../utils/Functions/Admin/bookingVerificationApi";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";
import { row } from "./PetServices/testing/render";

jest.mock("react-toastify", () => require("./PetServices/testing/mocks").toastMock());
jest.mock("../../utils/Functions/Api/apiClient", () => require("./PetServices/testing/mocks").apiClientMock());
jest.mock("../../utils/Functions/Bookings/getSingleBooking", () => ({ getSingleBookings: jest.fn() }));
jest.mock("../../utils/Functions/Bookings/getAllBookings", () => ({ getAllBookings: jest.fn(), getAllBookingsPaginated: jest.fn() }));
jest.mock("../../utils/Functions/Bookings/ManageBookings/manageBookings", () => ({ manageBookings: jest.fn() }));
jest.mock("../../utils/Functions/Admin/bookingVerificationApi", () => ({
  ...jest.requireActual("../../utils/Functions/Admin/bookingVerificationApi"),
  setBookingVerified: jest.fn(),
}));

const booking = (n, extra = {}) => ({ uid: `b${n}`, name: `Customer ${n}`, status: "CREATED", amount: n * 100, bookingDate: "2026-12-10", date: "2026-12-04", time: "10:00", serviceType: "VET", ...extra });

describe("all bookings (paged)", () => {
  const open = () => renderRoute(<AllBookingsTable />, { url: "/dashboard/all-bookings" });

  it("pages through bookings 50 at a time and opens one", async () => {
    const page0 = Array.from({ length: 50 }, (_, i) => booking(i + 1));
    getAllBookingsPaginated.mockImplementation((pageNo) => Promise.resolve(pageNo === 0 ? page0 : [booking(51, { serviceType: "DAYCARE" })]));
    open();
    expect(await screen.findByText("Customer 1")).toBeInTheDocument();
    expect(getAllBookingsPaginated).toHaveBeenCalledWith(0, 50);
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByText("50 rows")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Customer 51")).toBeInTheDocument();
    expect(screen.getByText("Page 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Filter Type (contains)"), { target: { value: "vet" } });
    expect(screen.getByText("No rows match the filters.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Filter Type (contains)"), { target: { value: "" } });
    fireEvent.keyDown(row("Customer 51"), { key: "Enter" });
    expect(currentLocation()).toBe("/dashboard/bookingDetail?type=DAYCARE&uid=b51");
  });

  it("goes back a page", async () => {
    getAllBookingsPaginated.mockImplementation((pageNo) => Promise.resolve(pageNo === 0 ? Array.from({ length: 50 }, (_, i) => booking(i + 1)) : [booking(99)]));
    open();
    await screen.findByText("Customer 1");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("Customer 99");
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(await screen.findByText("Customer 1")).toBeInTheDocument();
    expect(getAllBookingsPaginated).toHaveBeenLastCalledWith(0, 50);
  });

  it("a booking without a service type can't be opened", async () => {
    getAllBookingsPaginated.mockResolvedValue([booking(1, { serviceType: "" })]);
    open();
    fireEvent.click(await screen.findByText("Customer 1"));
    expect(toast.error).toHaveBeenCalledWith("This booking has no service type, so its details cannot be opened.");
    expect(screen.queryByTestId("location")).toBeNull();
  });

  it("load failures are reported with an empty table", async () => {
    getAllBookingsPaginated.mockRejectedValue(new Error("Forbidden"));
    open();
    expect(await screen.findByText("No bookings on this page.")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("Forbidden");
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });
});

describe("one listing's bookings", () => {
  const open = () => renderRoute(<BookingTable />, { url: "/dashboard/BookingTable?type=vets&uid=v1", path: "/dashboard/BookingTable" });

  it("lists the listing's bookings, filters by amount and opens one", async () => {
    getAllBookings.mockResolvedValue([booking(1), booking(5, { uid: undefined, id: "legacy-5" })]);
    open();
    expect(await screen.findByText("Customer 5")).toBeInTheDocument();
    expect(getAllBookings).toHaveBeenCalledWith("vets", "v1");
    fireEvent.change(screen.getByLabelText("Filter Amount (at least)"), { target: { value: "300" } });
    expect(screen.queryByText("Customer 1")).toBeNull();
    expect(screen.getByText("1 of 2 rows match")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Filter Amount (at least)"), { target: { value: "" } });
    fireEvent.click(screen.getByText("Customer 1"));
    expect(currentLocation()).toBe("/dashboard/bookingDetail?type=vets&uid=b1");
  });

  it("empty and failed loads", async () => {
    getAllBookings.mockRejectedValueOnce(new Error("Forbidden"));
    open();
    expect(await screen.findByText("No bookings for this listing.")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("Forbidden");
  });
});

describe("row actions (both lists)", () => {
  const actions = (customer) => within(screen.getByRole("group", { name: `Actions for the booking for ${customer}` }));

  beforeEach(() => {
    manageBookings.mockResolvedValue();
    setBookingVerified.mockResolvedValue();
    window.confirm = jest.fn(() => true);
  });

  it("all bookings: moves follow the status; a move updates the row in place without opening it", async () => {
    getAllBookingsPaginated.mockResolvedValue([
      booking(1),
      booking(2, { status: "CONFIRMED", verified: true }),
      booking(3, { status: "CANCELED" }),
    ]);
    renderRoute(<AllBookingsTable />, { url: "/dashboard/all-bookings" });
    await screen.findByText("Customer 1");
    const names = (customer) => actions(customer).getAllByRole("button").map((b) => b.textContent);
    expect(names("Customer 1")).toEqual(["Confirm", "Reject", "Cancel", "Verify"]);
    expect(names("Customer 2")).toEqual(["Complete", "Cancel", "Unverify"]);
    expect(names("Customer 3")).toEqual(["Verify"]); // final: verification only

    window.confirm.mockReturnValueOnce(false);
    fireEvent.click(actions("Customer 1").getByRole("button", { name: "Confirm" }));
    expect(window.confirm).toHaveBeenCalledWith("Confirm the booking for Customer 1? The customer is notified.");
    expect(manageBookings).not.toHaveBeenCalled();

    fireEvent.click(actions("Customer 1").getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Booking confirmed."));
    expect(manageBookings).toHaveBeenCalledWith("CONFIRMED", "b1");
    expect(within(row("Customer 1")).getByText("CONFIRMED")).toBeInTheDocument();
    expect(names("Customer 1")).toEqual(["Complete", "Cancel", "Verify"]);
    expect(screen.queryByTestId("location")).toBeNull(); // the row didn't open
    expect(getAllBookingsPaginated).toHaveBeenCalledTimes(1); // no reload

    fireEvent.click(actions("Customer 2").getByRole("button", { name: "Unverify" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Verification removed."));
    expect(setBookingVerified).toHaveBeenCalledWith("b2", false);
    expect(actions("Customer 2").getByRole("button", { name: "Verify" })).toBeInTheDocument();
  });

  it("one listing's bookings: failures keep the row as it was; buttons lock while saving", async () => {
    let finish;
    getAllBookings.mockResolvedValue([booking(1), booking(2)]);
    manageBookings.mockReturnValueOnce(new Promise((_, reject) => (finish = reject)));
    renderRoute(<BookingTable />, { url: "/dashboard/BookingTable?type=vets&uid=v1", path: "/dashboard/BookingTable" });
    await screen.findByText("Customer 1");
    fireEvent.click(actions("Customer 1").getByRole("button", { name: "Cancel" }));
    expect(actions("Customer 1").getByRole("button", { name: "Saving…" })).toBeDisabled();
    expect(actions("Customer 1").getByRole("button", { name: "Verify" })).toBeDisabled();
    finish(new Error("Booking can't move from CREATED to CANCELED."));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Booking can't move from CREATED to CANCELED."));
    expect(within(row("Customer 1")).getByText("CREATED")).toBeInTheDocument();
    expect(actions("Customer 1").getByRole("button", { name: "Cancel" })).toBeEnabled();

    fireEvent.click(actions("Customer 2").getByRole("button", { name: "Verify" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Booking verified."));
    expect(setBookingVerified).toHaveBeenCalledWith("b2", true);
    expect(actions("Customer 2").getByRole("button", { name: "Unverify" })).toBeInTheDocument();
  });
});

describe("booking detail", () => {
  const DETAIL = { uid: "b1", userName: "asha", expBillAmount: 800, bookingTime: "10:00", bookingDate: "2026-12-10", date: "2026-12-04", serviceType: "VET", bookingStatus: "CREATED" };
  const open = () => renderRoute(<AllBookings />, { url: "/dashboard/bookingDetail?type=VET&uid=b1", path: "/dashboard/bookingDetail" });
  const dialog = () => within(screen.getByRole("dialog"));

  beforeEach(() => {
    getSingleBookings.mockResolvedValue(DETAIL);
    manageBookings.mockResolvedValue();
    setBookingVerified.mockResolvedValue();
  });

  it("shows the booking", async () => {
    open();
    expect(await screen.findByText("Customer Name : asha")).toBeInTheDocument();
    expect(getSingleBookings).toHaveBeenCalledWith("VET", "b1");
    expect(screen.getByText("CREATED")).toHaveStyle("color: blue");
    expect(screen.getByText("Not verified")).toBeInTheDocument();
  });

  it("changes the status from the dialog; backing out changes nothing", async () => {
    open();
    await screen.findByText("Customer Name : asha");
    fireEvent.click(screen.getByRole("button", { name: "Edit Status" }));
    fireEvent.click(dialog().getByRole("button", { name: "Keep current status" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(manageBookings).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Edit Status" }));
    fireEvent.click(dialog().getByRole("button", { name: "Confirm" }));
    expect(await screen.findByText("CONFIRMED")).toBeInTheDocument();
    expect(manageBookings).toHaveBeenCalledWith("CONFIRMED", "b1");
    expect(toast.success).toHaveBeenCalledWith("Booking confirmed.");
  });

  it.each([
    ["Reject", "REJECTED"],
    ["Completed", "COMPLETED"],
    ["Cancel booking", "CANCELED"],
  ])("%s sets %s", async (button, status) => {
    open();
    await screen.findByText("Customer Name : asha");
    fireEvent.click(screen.getByRole("button", { name: "Edit Status" }));
    fireEvent.click(dialog().getByRole("button", { name: button }));
    expect(await screen.findByText(status)).toBeInTheDocument();
    expect(manageBookings).toHaveBeenCalledWith(status, "b1");
  });

  it("status failures are reported and the status stays", async () => {
    manageBookings.mockRejectedValueOnce(new Error("Invalid transition")).mockRejectedValueOnce({});
    open();
    await screen.findByText("Customer Name : asha");
    fireEvent.click(screen.getByRole("button", { name: "Edit Status" }));
    fireEvent.click(dialog().getByRole("button", { name: "Completed" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Invalid transition"));
    expect(screen.getByText("CREATED")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit Status" }));
    fireEvent.click(dialog().getByRole("button", { name: "Completed" }));
    await waitFor(() => expect(toast.error).toHaveBeenLastCalledWith("We couldn't update this booking."));
  });

  it("marks verified and shows who verified it, from the server", async () => {
    getSingleBookings.mockResolvedValueOnce(DETAIL).mockResolvedValueOnce({ ...DETAIL, verified: true, verifiedBy: "admin" }).mockResolvedValueOnce(null);
    open();
    await screen.findByText("Customer Name : asha");
    fireEvent.click(screen.getByRole("button", { name: "Mark verified" }));
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
    expect(await screen.findByText("Verified by admin")).toBeInTheDocument();
    expect(setBookingVerified).toHaveBeenCalledWith("b1", true);
    fireEvent.click(screen.getByRole("button", { name: "Remove verification" }));
    expect(await screen.findByText("Not verified")).toBeInTheDocument(); // reload returned nothing → local fallback
    expect(setBookingVerified).toHaveBeenLastCalledWith("b1", false);
  });

  it("verification failures are reported", async () => {
    setBookingVerified.mockRejectedValueOnce(new Error("Forbidden")).mockRejectedValueOnce({});
    open();
    await screen.findByText("Customer Name : asha");
    fireEvent.click(screen.getByRole("button", { name: "Mark verified" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Forbidden"));
    fireEvent.click(screen.getByRole("button", { name: "Mark verified" }));
    await waitFor(() => expect(toast.error).toHaveBeenLastCalledWith("We couldn't update verification."));
    expect(screen.getByRole("button", { name: "Mark verified" })).toBeEnabled();
  });

  it("a missing or unreadable booking says so instead of spinning forever", async () => {
    getSingleBookings.mockResolvedValueOnce(null);
    const { unmount } = open();
    expect(await screen.findByRole("alert")).toHaveTextContent("Booking not found.");
    unmount();
    getSingleBookings.mockRejectedValueOnce(new Error("Forbidden"));
    open();
    expect(await screen.findByRole("alert")).toHaveTextContent("Forbidden");
    unmount();
  });
});
