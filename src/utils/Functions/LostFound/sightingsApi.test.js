import { createSighting, fetchSightingsForReport } from "./sightingsApi";
import { apiClient } from "../Api/apiClient";
import { okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());

beforeEach(() => jest.clearAllMocks());

describe("fetchSightingsForReport", () => {
  it("needs a report id", async () => {
    await expect(fetchSightingsForReport("")).rejects.toThrow("Missing reportId");
    expect(apiClient.get).not.toHaveBeenCalled();
  });

  it("returns a plain list as is", async () => {
    apiClient.get.mockResolvedValue(okResponse([{ uid: "s1" }]));
    await expect(fetchSightingsForReport("r 1")).resolves.toEqual([{ uid: "s1" }]);
    expect(apiClient.get).toHaveBeenCalledWith("/reports/r%201/sightings", { headers: { accept: "application/json" } });
  });

  it("merges bucketed lists, de-duplicating by id, $oid, _id or time+address", async () => {
    apiClient.get.mockResolvedValue(
      okResponse({
        all: [{ uid: "s1" }, { _id: { $oid: "o1" } }, null, "junk"],
        sightings: [{ id: "s1" }, { _id: { $oid: "o1" } }, { _id: "m1" }, { _id: "m1" }],
        results: [{ seenAt: 5, address: "MG Road" }, { seen_at: 5, location: { address: "MG Road" } }, { note: "no key" }, { note: "no key" }],
      })
    );
    await expect(fetchSightingsForReport("r1")).resolves.toEqual([
      { uid: "s1" }, { _id: { $oid: "o1" } }, { _id: "m1" }, { seenAt: 5, address: "MG Road" }, { note: "no key" }, { note: "no key" },
    ]);
  });

  it("a single sighting document becomes a one-item list; anything else is empty", async () => {
    apiClient.get.mockResolvedValueOnce(okResponse({ reportId: "r1", seenAt: 1 }));
    await expect(fetchSightingsForReport("r1")).resolves.toEqual([{ reportId: "r1", seenAt: 1 }]);
    apiClient.get.mockResolvedValueOnce(okResponse({ other: true }));
    await expect(fetchSightingsForReport("r1")).resolves.toEqual([]);
    apiClient.get.mockResolvedValueOnce(okResponse("text"));
    await expect(fetchSightingsForReport("r1")).resolves.toEqual([]);
    apiClient.get.mockResolvedValueOnce(okResponse(null));
    await expect(fetchSightingsForReport("r1")).resolves.toEqual([]);
    apiClient.get.mockResolvedValueOnce({ data: [{ uid: "raw" }] });
    await expect(fetchSightingsForReport("r1")).resolves.toEqual([{ uid: "raw" }]);
  });
});

describe("createSighting", () => {
  it("needs a report id; posts JSON and returns the record", async () => {
    await expect(createSighting(null, {})).rejects.toThrow("Missing reportId");
    apiClient.post.mockResolvedValue(okResponse({ uid: "s9" }));
    await expect(createSighting("r1", { seenAt: 1 })).resolves.toEqual({ uid: "s9" });
    expect(apiClient.post).toHaveBeenCalledWith("/reports/r1/sightings", { seenAt: 1 }, { headers: { "Content-Type": "application/json", accept: "application/json" } });
  });
});
