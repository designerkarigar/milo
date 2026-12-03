import axios from "axios";
import { BaseUrl } from "../../Constants/Url";
import { getAuthToken } from "../Authentication/getAuthToken";

/**
 * Shared axios instance for the milo REST API.
 *
 * Auth is added per request by the interceptor. Per-request options:
 * - `skipAuth: true`     → public endpoint, never send a token.
 * - `optionalAuth: true` → send the token when signed in, still call when signed out.
 * - default              → token required; rejects with an Error when there is none.
 */
export const apiClient = axios.create({ baseURL: BaseUrl });

apiClient.interceptors.request.use(async (config) => {
  if (config.skipAuth) return config;

  const token = await getAuthToken();
  if (!token) {
    if (config.optionalAuth) return config;
    throw new Error("No authentication token available");
  }
  config.headers = config.headers || {};
  config.headers.token = token;
  return config;
});

/** API payload: `{ status, message, record }` (the HTTP body wraps it in `response`). */
export const responseBody = (response) => response?.data?.response ?? response?.data ?? null;

/** `record` from the payload, as returned (object, array or null). */
export const unwrapRecord = (response) => responseBody(response)?.record ?? null;

/** `record` as an array (a single object becomes a one-item list). */
export const unwrapList = (response) => {
  const record = unwrapRecord(response);
  if (Array.isArray(record)) return record;
  return record ? [record] : [];
};

/** First item when `record` is an array, otherwise the record itself. */
export const unwrapFirst = (response) => {
  const record = unwrapRecord(response);
  if (Array.isArray(record)) return record[0] ?? null;
  return record ?? null;
};

/** Some endpoints report failures as HTTP 200 with `status: "error"`; turn those into thrown errors. */
export const assertOk = (response, fallbackMessage = "Request failed.") => {
  const body = responseBody(response);
  if (body?.status === "error") {
    throw new Error(body.message || fallbackMessage);
  }
  return response;
};

/**
 * True when API Gateway has no resource for the called path: it answers 403 "Missing Authentication Token"
 * (on dev several backend routes aren't deployed to the gateway yet).
 */
export const isMissingGatewayRoute = (error) =>
  error?.response?.status === 403 && /missing authentication token/i.test(String(error?.response?.data?.message || ""));

/** Human-readable message from an axios error or a thrown Error. */
export const apiErrorMessage = (error, fallback = "Something went wrong.") =>
  error?.response?.data?.response?.message ||
  error?.response?.data?.message ||
  error?.message ||
  fallback;
