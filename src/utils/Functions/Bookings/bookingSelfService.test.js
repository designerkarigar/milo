import { canCustomerCancel } from "./bookingSelfService";

jest.mock("./ManageBookings/manageBookings", () => ({ manageBookings: jest.fn() }));

const NOW = new Date(2026, 11, 2, 15, 0); // 2 Dec 2026, 15:00 local

describe("canCustomerCancel", () => {
  it("allows pending bookings on or before their service day", () => {
    expect(canCustomerCancel({ uid: "b", bookingStatus: "CREATED", bookingDate: "02/12/2026" }, NOW)).toBe(true);
    expect(canCustomerCancel({ uid: "b", bookingStatus: "CONFIRMED", bookingDate: "05/12/2026" }, NOW)).toBe(true);
    expect(canCustomerCancel({ uid: "b", bookingStatus: "APPROVED" }, NOW)).toBe(true);
  });

  it("refuses past, started or closed bookings", () => {
    expect(canCustomerCancel({ uid: "b", bookingStatus: "CREATED", bookingDate: "01/12/2026" }, NOW)).toBe(false);
    expect(canCustomerCancel({ uid: "b", bookingStatus: "IN_PROGRESS", bookingDate: "05/12/2026" }, NOW)).toBe(false);
    expect(canCustomerCancel({ uid: "b", bookingStatus: "CANCELED" }, NOW)).toBe(false);
    expect(canCustomerCancel({ bookingStatus: "CREATED" }, NOW)).toBe(false);
  });

  it("uses fromDate for stays", () => {
    expect(canCustomerCancel({ uid: "b", bookingStatus: "CREATED", fromDate: "03/12/2026", bookingDate: "20/11/2026" }, NOW)).toBe(true);
    expect(canCustomerCancel({ uid: "b", bookingStatus: "CREATED", fromDate: "01/12/2026" }, NOW)).toBe(false);
  });
});
