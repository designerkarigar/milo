import { METRIC_SECTIONS, buildMetricCards, fetchMetrics } from "./metricsApi";
import { apiClient } from "../Api/apiClient";
import { errorResponse, httpError, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());

beforeEach(() => jest.clearAllMocks());

describe("buildMetricCards", () => {
  it("orders known sections, fills missing values with null, keeps unknown sections with raw keys", () => {
    const cards = buildMetricCards({ users: { total: 10, new7d: 2 }, reports: { open: 3, total: 9 }, generatedAt: 123, future: { widgets: 4 }, pets: null });
    expect(cards.map((c) => c.key)).toEqual(["reports", "users", "future"]);
    expect(cards[0]).toEqual({
      key: "reports", label: "Reported users", link: "/dashboard/reports", attentionValue: 3,
      items: [{ key: "open", label: "Open", value: 3 }, { key: "total", label: "All time", value: 9 }],
    });
    expect(cards[1].attentionValue).toBeNull();
    expect(cards[1].items).toContainEqual({ key: "new30d", label: "New · 30 days", value: null });
    expect(cards[2]).toEqual({ key: "future", label: "future", link: null, attentionValue: null, items: [{ key: "widgets", label: "widgets", value: 4 }] });
  });

  it("attention metric missing → null; empty record → no cards", () => {
    expect(buildMetricCards({ vets: { total: 1 } })[0].attentionValue).toBeNull();
    expect(buildMetricCards(null)).toEqual([]);
    expect(METRIC_SECTIONS.every((s) => s.key && s.label && s.metrics)).toBe(true);
  });
});

describe("fetchMetrics", () => {
  it("returns cards and generatedAt", async () => {
    apiClient.get.mockResolvedValue(okResponse({ places: { pendingReview: 2, published: 5 }, generatedAt: 99 }));
    const result = await fetchMetrics();
    expect(apiClient.get).toHaveBeenCalledWith("/admin/metrics");
    expect(result.generatedAt).toBe(99);
    expect(result.cards[0]).toMatchObject({ key: "places", attentionValue: 2 });
    apiClient.get.mockResolvedValue(okResponse(null));
    await expect(fetchMetrics()).resolves.toEqual({ cards: [], generatedAt: null });
  });

  it("old backend and non-admins get an 'unavailable' message", async () => {
    apiClient.get.mockResolvedValueOnce(errorResponse("Unsupported operation."));
    await expect(fetchMetrics()).resolves.toEqual({ unavailable: "Dashboard metrics need the latest backend deploy." });
    apiClient.get.mockResolvedValueOnce(errorResponse("User is not authorized"));
    await expect(fetchMetrics()).resolves.toEqual({ unavailable: "Metrics are available to admins only." });
  });

  it("other failures throw", async () => {
    apiClient.get.mockResolvedValueOnce(errorResponse("DB down"));
    await expect(fetchMetrics()).rejects.toThrow("DB down");
    apiClient.get.mockResolvedValueOnce(errorResponse(""));
    await expect(fetchMetrics()).rejects.toThrow("We couldn't load metrics.");
    apiClient.get.mockRejectedValueOnce(httpError(502, {}, ""));
    await expect(fetchMetrics()).rejects.toThrow("We couldn't load metrics.");
  });
});
