import { apiClient, apiErrorMessage, assertOk, unwrapRecord } from "../Api/apiClient";

/** Same limit as the backend (USER_SUSPENSION.REASON_MAX_LENGTH). */
export const SUSPENSION_REASON_MAX = 500;

/**
 * PUT /admin/suspendUser — Trust & Safety block of a member (members sign in with Firebase only). Suspending disables
 * their Firebase sign-in, signs them out everywhere, and the API refuses their calls; lifting restores access.
 * Resolves to `{ userName, suspended, signInBlocked }` (`signInBlocked: false` on suspend = the API block applies but
 * Firebase sign-in couldn't be disabled). Throws with the server's message when it refuses.
 */
export const setUserSuspended = async (userName, suspended, reason = "") => {
  const trimmed = String(reason || "").trim();
  if (suspended && !trimmed) throw new Error("Add a reason for the suspension.");
  if (trimmed.length > SUSPENSION_REASON_MAX) throw new Error(`Keep the reason under ${SUSPENSION_REASON_MAX} characters.`);
  const params = { userName, suspended: String(Boolean(suspended)) };
  if (suspended) params.reason = trimmed;
  const fallback = suspended ? "We couldn't suspend this account." : "We couldn't lift the suspension.";
  try {
    const response = assertOk(await apiClient.put("/admin/suspendUser", null, { params }), fallback);
    return unwrapRecord(response) || { userName, suspended: Boolean(suspended), signInBlocked: null };
  } catch (err) {
    throw new Error(apiErrorMessage(err, fallback));
  }
};

/** Toast text for a finished action, flagging a suspension whose Firebase sign-in block didn't apply. */
export const suspensionOutcomeMessage = (record) => {
  if (!record?.suspended) return "Suspension lifted. They can sign in again.";
  if (record.signInBlocked === true) return "Account suspended and signed out everywhere.";
  return "Account suspended. Their Firebase sign-in couldn't be blocked, but the app refuses every request.";
};
