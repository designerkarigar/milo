import axios from "axios";
import { BaseUrl } from "../../Constants/Url";
import { announceAccountSuspended, announceIfRecordSuspended } from "../Users/accountSuspension";
import { isCognitoToken, readStoredToken } from "./getAuthToken";
import { clearLocalSession } from "./_Logout";

const SIGNED_OUT_USERNAME = "none";

/** The member (Firebase) token a previous sign-in left in storage, or null (signed out, guest, or a Cognito admin). */
const storedMemberToken = () => {
  const token = readStoredToken();
  const userName = localStorage.getItem("username");
  if (!token || !userName || userName === SIGNED_OUT_USERNAME) return null;
  return isCognitoToken(token) ? null : token;
};

/**
 * Firebase ended a member's session without our sign-out — on a page load it re-checks the account, and a suspended
 * (disabled) or deleted account comes back signed out. Clears the session keys that sign-in left behind, then asks
 * GET /loggedInUser with the old token (still valid for up to an hour) why, so a suspended member sees the suspension
 * notice instead of silently landing on a guest page. Expired token / offline: the cleared session is all that happens.
 * Resolves to whether a stale session was found.
 */
export const handleLostMemberSession = async () => {
  const token = storedMemberToken();
  if (!token) return false;
  clearLocalSession();
  try {
    const { data } = await axios.get(`${BaseUrl}/loggedInUser`, { headers: { token } });
    const body = data?.response ?? data;
    if (body?.accountSuspended === true) announceAccountSuspended(body.reason);
    else announceIfRecordSuspended(body?.record);
  } catch {
    // The token no longer works (expired / revoked): nothing more to tell the member.
  }
  return true;
};
