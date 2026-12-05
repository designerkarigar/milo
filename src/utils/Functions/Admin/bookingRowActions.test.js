import { BOOKING_MOVES, bookingMovesFor } from "./bookingRowActions";

it("open bookings offer their usual next steps; final ones offer none", () => {
  expect(bookingMovesFor({ status: "created" })).toEqual(["CONFIRMED", "REJECTED", "CANCELED"]);
  expect(bookingMovesFor({ bookingStatus: "CONFIRMED" })).toEqual(["COMPLETED", "CANCELED"]);
  expect(bookingMovesFor({ status: "APPROVED" })).toEqual(["COMPLETED", "CANCELED"]);
  expect(bookingMovesFor({ status: "IN_PROGRESS" })).toEqual(["COMPLETED", "CANCELED"]);
  ["REJECTED", "CANCELED", "EXPIRED", "COMPLETED", "NO_SHOW", "", undefined].forEach((status) => expect(bookingMovesFor({ status })).toEqual([]));
  expect(bookingMovesFor(null)).toEqual([]);
});

it("every offered move has a label and a toast", () => {
  ["CREATED", "CONFIRMED"].flatMap((status) => bookingMovesFor({ status })).forEach((move) => {
    expect(BOOKING_MOVES[move]).toEqual(expect.objectContaining({ label: expect.any(String), done: expect.any(String) }));
  });
});
