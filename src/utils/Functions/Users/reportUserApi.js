import { apiClient, apiErrorMessage, assertOk } from "../Api/apiClient";

/** Backend REPORT_USER_CATEGORY with labels (the backend rejects anything else once the 2026-12-01 fix is deployed). */
export const REPORT_CATEGORIES = [
  { value: "ABUSIVE_MESSAGES", label: "Abusive or offensive messages" },
  { value: "ABUSIVE_BEHAVIOUR", label: "Abusive behaviour" },
  { value: "STALKER", label: "Stalking or harassment" },
  { value: "OTHER", label: "Something else" },
];
export const MAX_REASON_LENGTH = 1000;

export const validateReport = ({ category, reason }) => {
  const errors = {};
  if (!REPORT_CATEGORIES.some((c) => c.value === category)) errors.category = "Choose what happened.";
  if (category === "OTHER" && !String(reason || "").trim()) errors.reason = "Tell us briefly what happened.";
  if (String(reason || "").length > MAX_REASON_LENGTH) errors.reason = `Keep it under ${MAX_REASON_LENGTH} characters.`;
  return errors;
};

/** The reporter is set by the server from the signed-in user; reports are visible only to the reporter and admins. */
export const reportUser = async (toUserName, { category, reason }) => {
  try {
    const response = await apiClient.post("/reportUser", { toUserName, category, reason: String(reason || "").trim() });
    assertOk(response, "We couldn't send your report.");
  } catch (err) {
    throw new Error(apiErrorMessage(err, "We couldn't send your report."));
  }
};
