import { getSingleBookings } from "./getSingleBooking";
import { apiClient } from "../Api/apiClient";
import { errorResponse, httpError, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());

it("reads one booking through the shared API client (auth token added by its interceptor), path segments encoded", async () => {
  apiClient.get.mockResolvedValue(okResponse([{ uid: "b/1", bookingStatus: "CREATED" }]));
  await expect(getSingleBookings("VET", "b/1")).resolves.toEqual({ uid: "b/1", bookingStatus: "CREATED" });
  expect(apiClient.get).toHaveBeenCalledWith("/bookings/VET/b%2F1");
});

it.each([
  ["no records", okResponse([])],
  ["no record list", okResponse(null)],
])("%s → undefined (the page shows 'Booking not found.')", async (_case, response) => {
  apiClient.get.mockResolvedValue(response);
  await expect(getSingleBookings("VET", "b1")).resolves.toBeUndefined();
});

it("an error answer is thrown with the API's message", async () => {
  apiClient.get.mockResolvedValue(errorResponse("Forbidden"));
  await expect(getSingleBookings("VET", "b1")).rejects.toThrow("Forbidden");
  apiClient.get.mockResolvedValue(errorResponse(""));
  await expect(getSingleBookings("VET", "b1")).rejects.toThrow("Something went wrong. Please try again.");
});

it("a failed request is thrown with the API's message, or a fallback", async () => {
  apiClient.get.mockRejectedValue(httpError(403, { response: { message: "Not your booking" } }));
  await expect(getSingleBookings("VET", "b1")).rejects.toThrow("Not your booking");
  apiClient.get.mockRejectedValue({});
  await expect(getSingleBookings("VET", "b1")).rejects.toThrow("Something went wrong. Please try again.");
});
