import { MAX_REASON_LENGTH, reportUser, validateReport } from "./reportUserApi";
import { fetchUserDisplayNames, FALLBACK_NAME } from "./userDisplayNames";
import { apiClient } from "../Api/apiClient";
import { errorResponse, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());

beforeEach(() => jest.clearAllMocks());

describe("report a user", () => {
  it("validates category and reason", () => {
    expect(validateReport({ category: "SPAM" })).toEqual({ category: "Choose what happened." });
    expect(validateReport({ category: "OTHER", reason: " " })).toEqual({ reason: "Tell us briefly what happened." });
    expect(validateReport({ category: "STALKER", reason: "x".repeat(MAX_REASON_LENGTH + 1) })).toEqual({ reason: `Keep it under ${MAX_REASON_LENGTH} characters.` });
    expect(validateReport({ category: "ABUSIVE_MESSAGES" })).toEqual({});
  });

  it("posts only the target, category and trimmed reason (the reporter is set server-side)", async () => {
    apiClient.post.mockResolvedValue(okResponse(null));
    await reportUser("bob", { category: "OTHER", reason: " spam " });
    expect(apiClient.post).toHaveBeenCalledWith("/reportUser", { toUserName: "bob", category: "OTHER", reason: "spam" });
    await reportUser("bob", { category: "STALKER" });
    expect(apiClient.post.mock.calls[1][1].reason).toBe("");
    apiClient.post.mockResolvedValue(errorResponse(""));
    await expect(reportUser("bob", { category: "OTHER" })).rejects.toThrow("We couldn't send your report.");
  });
});

describe("display names", () => {
  it("'You' for me, full name, name, or fallback; deduped and cached", async () => {
    apiClient.get.mockImplementation((_url, { params }) => {
      if (params.userName === "asha") return Promise.resolve(okResponse([{ firstName: "Asha", lastName: "K" }]));
      if (params.userName === "nick") return Promise.resolve(okResponse({ name: "Nick" }));
      if (params.userName === "blank") return Promise.resolve(okResponse(null));
      return Promise.reject(new Error("down"));
    });
    const names = await fetchUserDisplayNames(["asha", "me", "nick", "asha", null, "blank", "broken"], "me");
    expect(names).toEqual({ asha: "Asha K", me: "You", nick: "Nick", blank: FALLBACK_NAME, broken: FALLBACK_NAME });
    expect(apiClient.get).toHaveBeenCalledWith("/user", { params: { useQueryFilter: true, userName: "asha" } });
    const calls = apiClient.get.mock.calls.length;
    await fetchUserDisplayNames(["asha"], "me");
    expect(apiClient.get.mock.calls.length).toBe(calls);
    await expect(fetchUserDisplayNames()).resolves.toEqual({});
  });
});
