import { searchAll, searchPets } from "./searchApi";
import { apiClient } from "../Api/apiClient";

jest.mock("../Api/apiClient", () => ({
  apiClient: { get: jest.fn() },
  responseBody: (response) => response?.data?.response ?? null,
  unwrapList: () => [],
}));

const reply = (results) => ({ data: { response: { status: "ok", results } } });

describe("pet search", () => {
  it("searchPets tags hits as pets and skips short queries", async () => {
    apiClient.get.mockResolvedValue(reply([{ uid: "p1", entityType: "pets", name: "Rex" }, { name: "no uid" }]));
    expect(await searchPets("d")).toEqual([]);
    const hits = await searchPets(" labrador ");
    expect(apiClient.get).toHaveBeenCalledWith("/userOperations/searchPets", { params: { query: "labrador", limit: 50 } });
    expect(hits).toEqual([{ uid: "p1", entityType: "pets", name: "Rex" }]);
  });

  it("searchAll: everything = providers + pets; a failing pet search keeps provider hits", async () => {
    apiClient.get.mockImplementation(async (path) => {
      if (path === "/userOperations/searchPets") throw new Error("down");
      return reply([{ uid: "v1", entityType: "vets", name: "Vet" }]);
    });
    expect((await searchAll("dog")).map((h) => h.uid)).toEqual(["v1"]);
  });

  it("searchAll: the pets type only calls searchPets", async () => {
    apiClient.get.mockResolvedValue(reply([{ uid: "p1", name: "Rex" }]));
    const hits = await searchAll("rex", "pets");
    expect(apiClient.get).toHaveBeenCalledTimes(1);
    expect(hits[0].entityType).toBe("pets");
  });
});
