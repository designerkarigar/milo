// Shared builders for tests of code that calls the milo API through `apiClient` (axios).
//
// Usage in a test file (jest.mock is hoisted, so the factory must be inline):
//   jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());
//   import { apiClient } from "../Api/apiClient";
//   apiClient.get.mockResolvedValue(okResponse([{ uid: "p1" }]));
//
// The real response helpers (unwrapList, assertOk, apiErrorMessage, ...) are kept, so tests exercise the same
// parsing the app uses; only the HTTP methods are replaced with jest.fn().

/** HTTP 200 whose API payload is `{ status: "ok", record, ...extra }` (wrapped in `response`, as the gateway sends). */
export const okResponse = (record, extra = {}) => ({
  status: 200,
  data: { response: { status: "ok", message: "ok", record, ...extra } },
});

/** HTTP 200 carrying an API-level failure (`status: "error"`), as many milo endpoints report errors. */
export const errorResponse = (message = "Request failed.", extra = {}) => ({
  status: 200,
  data: { response: { status: "error", message, ...extra } },
});

/** Rejected axios call (network/HTTP error) with an optional body, e.g. API Gateway's 403 for a missing route. */
export const httpError = (status, data = {}, message = `Request failed with status code ${status}`) =>
  Object.assign(new Error(message), { response: { status, data } });

/** The API Gateway answer for a path that has no resource on the stage. */
export const missingRouteError = () => httpError(403, { message: "Missing Authentication Token" });

/** jest.mock factory for `utils/Functions/Api/apiClient`: real response helpers, jest.fn() HTTP methods. */
export const mockApiClientModule = () => {
  const helpers = jest.requireActual("../utils/Functions/Api/apiResponse");
  return {
    ...helpers,
    attachAuthToken: jest.fn(async (config) => config),
    apiClient: {
      get: jest.fn(),
      post: jest.fn(),
      put: jest.fn(),
      patch: jest.fn(),
      delete: jest.fn(),
      request: jest.fn(),
    },
  };
};
