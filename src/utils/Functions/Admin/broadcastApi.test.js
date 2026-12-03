import { MAX_BODY, MAX_TITLE, buildTriggerBody, runBookingRemindersNow, sendBroadcast, summarizeResult, validateBroadcast } from "./broadcastApi";
import { apiClient } from "../Api/apiClient";
import { errorResponse, httpError, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());

beforeEach(() => jest.clearAllMocks());

const form = (over = {}) => ({ templateKey: "GENERAL_ANNOUNCEMENT", audience: "ALL", userNames: "", title: " Hi ", body: " Hello all ", imageUrl: "", ...over });

describe("validateBroadcast", () => {
  it("accepts a complete form", () => {
    expect(validateBroadcast(form())).toEqual({});
  });

  it("requires a known template and audience, title and body", () => {
    expect(validateBroadcast({ templateKey: "HACK", audience: "GROUP" })).toEqual({
      templateKey: "Choose a type.", audience: "Choose who receives it.", title: "Required.", body: "Required.",
    });
  });

  it("USER needs exactly one userName (deduped); USERS at least one", () => {
    expect(validateBroadcast(form({ audience: "USER", userNames: "a, b" })).userNames).toBe("Enter exactly one userName.");
    expect(validateBroadcast(form({ audience: "USER", userNames: "a a" })).userNames).toBeUndefined();
    expect(validateBroadcast(form({ audience: "USERS", userNames: " ,  " })).userNames).toBe("Enter at least one userName.");
    expect(validateBroadcast(form({ audience: "USERS", userNames: "a\nb" })).userNames).toBeUndefined();
  });

  it("enforces length limits and https images", () => {
    const errs = validateBroadcast(form({ title: "x".repeat(MAX_TITLE + 1), body: "y".repeat(MAX_BODY + 1), imageUrl: "http://x/i.png" }));
    expect(errs).toEqual({ title: `Up to ${MAX_TITLE} characters.`, body: `Up to ${MAX_BODY} characters.`, imageUrl: "Must be an https:// URL." });
    expect(validateBroadcast(form({ imageUrl: " HTTPS://x/i.png " }))).toEqual({});
  });
});

describe("buildTriggerBody", () => {
  it("builds recipients per audience and trims overrides", () => {
    expect(buildTriggerBody(form())).toEqual({ templateKey: "GENERAL_ANNOUNCEMENT", recipients: { type: "ALL" }, overrides: { title: "Hi", body: "Hello all" } });
    expect(buildTriggerBody(form({ audience: "USER", userNames: " bob " })).recipients).toEqual({ type: "USER", userName: "bob" });
    expect(buildTriggerBody(form({ audience: "USERS", userNames: "a,b,a", imageUrl: " https://i " }))).toMatchObject({
      recipients: { type: "USERS", userNames: ["a", "b"] },
      overrides: { imageUrl: "https://i" },
    });
  });
});

describe("summarizeResult", () => {
  it("summarises counts", () => {
    expect(summarizeResult({ result: { results: { PUSH: { created: 1, delivery: { successCount: 2, failureCount: 1 }, duplicates: 3 } } } }))
      .toBe("1 inbox entry · 2 device(s) reached · 1 failed · 3 already notified");
    expect(summarizeResult({ result: { results: { PUSH: { created: 2, delivery: { successCount: 0, failureCount: 0 } } } } }))
      .toBe("2 inbox entries · 0 device(s) reached");
  });

  it("falls back to status, delivery message, then 'Sent.'", () => {
    expect(summarizeResult({ result: { results: { PUSH: { status: "NO_TOKENS" } } } })).toBe("no tokens");
    expect(summarizeResult({ result: { results: { PUSH: { delivery: { message: "queued" } } } } })).toBe("queued");
    expect(summarizeResult(null)).toBe("Sent.");
  });
});

describe("API calls", () => {
  it("sendBroadcast posts the trigger body and returns a summary", async () => {
    apiClient.post.mockResolvedValue({ data: { response: { status: "ok", result: { results: { PUSH: { created: 1 } } } } } });
    await expect(sendBroadcast(form())).resolves.toMatchObject({ summary: "1 inbox entry" });
    expect(apiClient.post).toHaveBeenCalledWith("/notifications/trigger", buildTriggerBody(form()));
  });

  it("sendBroadcast surfaces API errors, result errors and HTTP errors", async () => {
    apiClient.post.mockResolvedValueOnce(errorResponse("Not authorized"));
    await expect(sendBroadcast(form())).rejects.toThrow("Not authorized");
    apiClient.post.mockResolvedValueOnce(errorResponse("", { result: { error: "Template missing" } }));
    await expect(sendBroadcast(form())).rejects.toThrow("Template missing");
    apiClient.post.mockRejectedValueOnce(httpError(500, { message: "boom" }));
    await expect(sendBroadcast(form())).rejects.toThrow("boom");
  });

  it("runBookingRemindersNow returns numeric counts", async () => {
    apiClient.post.mockResolvedValueOnce({ data: { response: { status: "ok", scanned: "4", due: 2, notified: null } } });
    await expect(runBookingRemindersNow()).resolves.toEqual({ scanned: 4, due: 2, notified: 0 });
    expect(apiClient.post).toHaveBeenCalledWith("/notifications/runBookingReminders");
    apiClient.post.mockResolvedValueOnce(errorResponse(""));
    await expect(runBookingRemindersNow()).rejects.toThrow("Booking reminders couldn't be run.");
  });
});
