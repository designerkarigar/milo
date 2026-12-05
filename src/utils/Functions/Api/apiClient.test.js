import {
  apiClient,
  apiErrorMessage,
  assertOk,
  attachAuthToken,
  isMissingGatewayRoute,
  responseBody,
  unwrapFirst,
  unwrapList,
  unwrapRecord,
} from "./apiClient";
import { getAuthToken } from "../Authentication/getAuthToken";
import { noticeAccountSuspension } from "../Users/accountSuspension";
import { errorResponse, httpError, missingRouteError, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Authentication/getAuthToken", () => ({ getAuthToken: jest.fn() }));

beforeEach(() => jest.clearAllMocks());

it("the shared client announces account-suspension refusals (response interceptor)", () => {
  expect(apiClient.interceptors.response.handlers.some((h) => h && h.fulfilled === noticeAccountSuspension)).toBe(true);
});

describe("attachAuthToken (request interceptor)", () => {
  it("is registered on the shared client", () => {
    expect(apiClient.interceptors.request.handlers.some((h) => h && h.fulfilled === attachAuthToken)).toBe(true);
  });

  it("adds the token header when signed in", async () => {
    getAuthToken.mockResolvedValue("tok");
    await expect(attachAuthToken({ headers: { a: "1" } })).resolves.toEqual({ headers: { a: "1", token: "tok" } });
    await expect(attachAuthToken({})).resolves.toEqual({ headers: { token: "tok" } });
  });

  it("skipAuth never asks for a token", async () => {
    await expect(attachAuthToken({ skipAuth: true })).resolves.toEqual({ skipAuth: true });
    expect(getAuthToken).not.toHaveBeenCalled();
  });

  it("optionalAuth calls without a token when signed out; default refuses", async () => {
    getAuthToken.mockResolvedValue(null);
    await expect(attachAuthToken({ optionalAuth: true })).resolves.toEqual({ optionalAuth: true });
    await expect(attachAuthToken({})).rejects.toThrow("No authentication token available");
  });
});

describe("response helpers", () => {
  it("read the payload whether or not the gateway wrapped it in `response`", () => {
    expect(responseBody(okResponse([1]))).toMatchObject({ status: "ok", record: [1] });
    expect(responseBody({ data: { status: "ok" } })).toEqual({ status: "ok" });
    expect(responseBody(undefined)).toBeNull();
  });

  it("unwrap records as given, as a list, or the first item", () => {
    expect(unwrapRecord(okResponse({ a: 1 }))).toEqual({ a: 1 });
    expect(unwrapRecord({ data: {} })).toBeNull();
    expect(unwrapList(okResponse([1, 2]))).toEqual([1, 2]);
    expect(unwrapList(okResponse({ a: 1 }))).toEqual([{ a: 1 }]);
    expect(unwrapList(okResponse(null))).toEqual([]);
    expect(unwrapFirst(okResponse([{ a: 1 }, { a: 2 }]))).toEqual({ a: 1 });
    expect(unwrapFirst(okResponse([]))).toBeNull();
    expect(unwrapFirst(okResponse({ a: 1 }))).toEqual({ a: 1 });
    expect(unwrapFirst(okResponse(undefined))).toBeNull();
  });

  it("assertOk throws API-level errors with the server message or a fallback", () => {
    const ok = okResponse([]);
    expect(assertOk(ok)).toBe(ok);
    expect(() => assertOk(errorResponse("Nope"))).toThrow("Nope");
    expect(() => assertOk(errorResponse(""), "Fallback")).toThrow("Fallback");
    expect(() => assertOk(errorResponse(""))).toThrow("Request failed.");
  });

  it("isMissingGatewayRoute recognises only API Gateway's 403 for an unknown path", () => {
    expect(isMissingGatewayRoute(missingRouteError())).toBe(true);
    expect(isMissingGatewayRoute(httpError(403, { message: "User is not authorized" }))).toBe(false);
    expect(isMissingGatewayRoute(httpError(404, { message: "Missing Authentication Token" }))).toBe(false);
    expect(isMissingGatewayRoute(new Error("x"))).toBe(false);
  });

  it("apiErrorMessage prefers the API message, then the HTTP body, then the error, then the fallback", () => {
    expect(apiErrorMessage(httpError(400, { response: { message: "api says" }, message: "body says" }))).toBe("api says");
    expect(apiErrorMessage(httpError(400, { message: "body says" }))).toBe("body says");
    expect(apiErrorMessage(new Error("plain"))).toBe("plain");
    expect(apiErrorMessage(null, "fallback")).toBe("fallback");
    expect(apiErrorMessage(undefined)).toBe("Something went wrong.");
  });
});
