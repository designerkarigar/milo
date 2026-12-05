import { apiClient } from "../Api/apiClient";
import {
  activityActionLabel,
  activityEntityForDetailType,
  activityItemLink,
  activityKindFilters,
  activityStatusBadge,
  fetchActivity,
  loginPlatformLabel,
  loginProviderLabel,
  rangeStart,
} from "./activityApi";

jest.mock("../Api/apiClient", () => ({
  ...jest.requireActual("../Api/apiResponse"),
  apiClient: { get: jest.fn() },
}));

const page = (record, nextCursor = null) => ({ data: { response: { status: "ok", record, nextCursor } } });

it("sends only the filters that are set, plus the page size and cursor", async () => {
  apiClient.get.mockResolvedValue(page([{ uid: "a" }], "123_a"));
  await expect(fetchActivity({ userName: " bob ", entity: "", action: undefined, status: null, from: 1000 }, { cursor: "9_x" })).resolves.toEqual({
    records: [{ uid: "a" }],
    nextCursor: "123_a",
  });
  expect(apiClient.get).toHaveBeenCalledWith("/admin/activity", { params: { limit: 50, userName: "bob", from: 1000, cursor: "9_x" } });
});

it("an empty log is an empty page; refusals and HTTP errors throw the server's message", async () => {
  apiClient.get.mockResolvedValueOnce({ data: { response: { status: "ok", message: "No activity found." } } });
  await expect(fetchActivity()).resolves.toEqual({ records: [], nextCursor: null });
  apiClient.get.mockResolvedValueOnce({ data: { response: { status: "error", message: "entityReference needs entity." } } });
  await expect(fetchActivity({ entityReference: "x" })).rejects.toThrow("entityReference needs entity.");
  apiClient.get.mockRejectedValueOnce({});
  await expect(fetchActivity()).rejects.toThrow("We couldn't load the activity log.");
});

it("labels actions, results, providers and platforms", () => {
  expect(activityActionLabel({ action: "LOGIN" })).toBe("Signed in");
  expect(activityActionLabel({ action: "suspendUser" })).toBe("Suspension");
  expect(activityActionLabel({ action: "takeDownListing" })).toBe("Took down listing");
  expect(activityActionLabel({ action: "updateStatus" })).toBe("Changed status");
  expect(activityActionLabel({ action: "inbox" })).toBe("Read notifications");
  expect(activityActionLabel({ action: "cancelRequest" })).toBe("cancel request");
  expect(activityActionLabel({ action: "MARK_REUNITED" })).toBe("mark reunited");
  expect(activityActionLabel({ action: "unknown", oprType: "loggedInUser" })).toBe("Called loggedInUser");
  expect(activityActionLabel({})).toBe("—");
  expect(activityActionLabel({ action: "sendCMsgToAll" })).toBe("Broadcast");
  expect(activityActionLabel({ action: "CLOSE_CLAIM" })).toBe("Closed claim");
  expect(activityKindFilters("ADMIN")).toEqual({ adminOnly: "true" });
  expect(activityKindFilters("LOGIN")).toEqual({ action: "LOGIN" });
  expect(activityStatusBadge("ABORTED")).toEqual(["warning", "Refused"]);
  expect(activityStatusBadge("PENDING")).toEqual(["secondary", "PENDING"]);
  expect(loginProviderLabel("google.com")).toBe("Google");
  expect(loginProviderLabel("github.com")).toBe("github.com");
  expect(loginPlatformLabel("app")).toBe("Mobile app");
  expect(loginPlatformLabel(undefined)).toBe("—");
});

it("links items to their dashboard page", () => {
  expect(activityItemLink("user", "a b@x")).toBe("/dashboard/manage_user?username=a%20b%40x");
  expect(activityItemLink("services", "s1")).toBe("/dashboard/DetailPage?type=serviceProviders&uid=s1");
  expect(activityItemLink("pets", "p1")).toBeNull();
  expect(activityItemLink("vets", "")).toBeNull();
  expect(activityEntityForDetailType("serviceProviders")).toBe("services");
  expect(activityEntityForDetailType("nope")).toBeNull();
});

it("range start: days back from now; the 90-day choice leaves it to the server", () => {
  expect(rangeStart("7", 10 * 86400000)).toBe(3 * 86400000);
  expect(rangeStart("90", 10)).toBeUndefined();
  expect(rangeStart("bogus", 10)).toBeUndefined();
});
