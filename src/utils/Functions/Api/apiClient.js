import axios from "axios";
import { BaseUrl } from "../../Constants/Url";
import { getAuthToken } from "../Authentication/getAuthToken";
import { noticeAccountSuspension } from "../Users/accountSuspension";

export {
  responseBody,
  unwrapRecord,
  unwrapList,
  unwrapFirst,
  assertOk,
  isMissingGatewayRoute,
  apiErrorMessage,
} from "./apiResponse";

/**
 * Shared axios instance for the milo REST API.
 *
 * Auth is added per request by the interceptor. Per-request options:
 * - `skipAuth: true`     → public endpoint, never send a token.
 * - `optionalAuth: true` → send the token when signed in, still call when signed out.
 * - default              → token required; rejects with an Error when there is none.
 */
export const apiClient = axios.create({ baseURL: BaseUrl });

/** Request interceptor: adds the `token` header per the options above. Exported for tests. */
export const attachAuthToken = async (config) => {
  if (config.skipAuth) return config;

  const token = await getAuthToken();
  if (!token) {
    if (config.optionalAuth) return config;
    throw new Error("No authentication token available");
  }
  config.headers = config.headers || {};
  config.headers.token = token;
  return config;
};

apiClient.interceptors.request.use(attachAuthToken);
// A suspended member's calls come back as { accountSuspended: true } — show the suspension notice app-wide.
apiClient.interceptors.response.use(noticeAccountSuspension);
