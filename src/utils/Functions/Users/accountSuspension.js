// A suspended member's API calls are refused with { status: "error", accountSuspended: true, reason } (GET /loggedInUser
// still answers, with record.suspended / record.suspension). Pure — no axios / Firebase imports — so apiClient can use it.

export const ACCOUNT_SUSPENDED_EVENT = "milo:account-suspended";

/** Tells the app (AccountSuspendedNotice) that this member is suspended. */
export const announceAccountSuspended = (reason = "") => {
  window.dispatchEvent(new CustomEvent(ACCOUNT_SUSPENDED_EVENT, { detail: { reason: reason || "" } }));
};

/** Response interceptor: announces a suspension refusal and passes the response on unchanged. */
export const noticeAccountSuspension = (response) => {
  const body = response?.data?.response ?? response?.data ?? null;
  if (body?.accountSuspended === true) announceAccountSuspended(body.reason);
  return response;
};

/** A /loggedInUser record that is suspended → announce it. Returns whether it was. */
export const announceIfRecordSuspended = (record) => {
  if (record?.suspended !== true) return false;
  announceAccountSuspended(record.suspension?.reason);
  return true;
};
