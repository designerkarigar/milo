import { bookingVerificationText, setBookingVerified } from "./bookingVerificationApi";
import { apiClient } from "../Api/apiClient";
import { errorResponse, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());

beforeEach(() => jest.clearAllMocks());

it("sets verified via the admin route as a string flag", async () => {
  apiClient.put.mockResolvedValue(okResponse(null));
  await setBookingVerified("b1", 1);
  expect(apiClient.put).toHaveBeenCalledWith("/admin/verify/bookings", null, { params: { uid: "b1", verified: "true" } });
  await setBookingVerified("b1", false);
  expect(apiClient.put).toHaveBeenLastCalledWith("/admin/verify/bookings", null, { params: { uid: "b1", verified: "false" } });
  apiClient.put.mockResolvedValue(errorResponse(""));
  await expect(setBookingVerified("b1", true)).rejects.toThrow("We couldn't update the verification.");
});

it("verification text", () => {
  expect(bookingVerificationText({ verified: false })).toBeNull();
  expect(bookingVerificationText(null)).toBeNull();
  expect(bookingVerificationText({ verified: true })).toBe("Verified");
  expect(bookingVerificationText({ verified: true, verifiedBy: "admin" })).toBe("Verified by admin");
  expect(bookingVerificationText({ verified: true, verifiedBy: "admin", verifiedAt: Date.UTC(2026, 11, 3, 12) })).toMatch(/^Verified by admin on .*2026$/);
});
