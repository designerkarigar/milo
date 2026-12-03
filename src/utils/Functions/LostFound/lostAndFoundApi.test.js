import { fetchLostAndFoundBrowse, fetchLostAndFoundById } from "./lostAndFoundApi";
import { apiClient } from "../Api/apiClient";

jest.mock("../Api/apiClient", () => ({
  apiClient: { get: jest.fn() },
  apiErrorMessage: (e, f) => e?.message || f,
  assertOk: (r) => r,
  responseBody: (r) => r?.data?.response ?? null,
  unwrapRecord: (r) => r?.data?.response?.record ?? null,
}));
jest.mock("../Users/profileApi", () => ({ cleanLocation: (l) => l }));

const page = (records) => ({ data: { response: { status: "ok", record: records } } });

beforeEach(() => apiClient.get.mockReset());

describe("Lost & Found reads (public for guests)", () => {
  it("guests browse the public route without a token and without merging own reports", async () => {
    apiClient.get.mockResolvedValue(page([{ uid: "r1", status: "LOST" }]));
    const { items, hasMore } = await fetchLostAndFoundBrowse({ pageNo: 0, pageSize: 20, status: "LOST" }, { signedIn: false });
    expect(apiClient.get).toHaveBeenCalledTimes(1);
    expect(apiClient.get).toHaveBeenCalledWith("/web/lostAndFound", {
      params: { pageNo: "0", pageSize: "20", status: "LOST", useQueryFilter: true },
      skipAuth: true,
    });
    expect(items.map((r) => r.uid)).toEqual(["r1"]);
    expect(hasMore).toBe(false);
  });

  it("signed-in users browse /lostAndFound and get their own reports merged on page 1", async () => {
    apiClient.get
      .mockResolvedValueOnce(page([{ uid: "other", status: "LOST" }]))
      .mockResolvedValueOnce(page([{ uid: "mine", status: "LOST" }]));
    const { items } = await fetchLostAndFoundBrowse({ pageNo: 0, pageSize: 20 }, { signedIn: true });
    expect(apiClient.get.mock.calls[0][0]).toBe("/lostAndFound");
    expect(apiClient.get.mock.calls[0][1].skipAuth).toBeUndefined();
    expect(items.map((r) => r.uid)).toEqual(["mine", "other"]);
  });

  it("report by uid: public route for guests, authorized route when signed in (default)", async () => {
    apiClient.get.mockResolvedValue(page([{ uid: "a b" }]));
    await fetchLostAndFoundById("a b", { signedIn: false });
    expect(apiClient.get).toHaveBeenLastCalledWith("/web/lostAndFound/a%20b", { skipAuth: true });
    await fetchLostAndFoundById("a b");
    expect(apiClient.get).toHaveBeenLastCalledWith("/lostAndFound/a%20b", {});
  });
});
