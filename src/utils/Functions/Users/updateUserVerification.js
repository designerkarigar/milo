import { apiClient, apiErrorMessage, assertOk } from "../Api/apiClient";

// Detail-page type → PUT /admin/verify/{type}. Users are addressed by userName, everything else by uid.
const VERIFY_TYPES = { creches: "creches", vets: "vets", user: "user", serviceProviders: "services", ngo: "ngo" };

/**
 * PUT /admin/verify/{type}?uid|userName&verified. Throws with the server's message when it refuses (HTTP error or a
 * 200 with status "error"), so callers never report a verification that didn't happen.
 */
export const updateUserVerification = async (type, id, status) => {
  const verifyType = VERIFY_TYPES[type];
  if (!verifyType) throw new Error(`Unknown verification type: ${type}`);
  const params = { [type === "user" ? "userName" : "uid"]: id, verified: String(Boolean(status)) };
  const fallback = "We couldn't update verification.";
  try {
    assertOk(await apiClient.put(`/admin/verify/${verifyType}`, null, { params }), fallback);
  } catch (err) {
    throw new Error(apiErrorMessage(err, fallback));
  }
};
