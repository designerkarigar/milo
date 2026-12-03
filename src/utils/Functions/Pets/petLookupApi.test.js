import { fetchPetBreeds, fetchPetTypes, resetPetLookupCache } from "./petLookupApi";
import { apiClient } from "../Api/apiClient";

jest.mock("../Api/apiClient", () => ({
  apiClient: { get: jest.fn() },
  responseBody: (response) => response?.data?.response ?? null,
  unwrapList: (response) => response?.data?.response?.record || [],
}));

const ok = (record) => ({ data: { response: { status: "ok", record } } });

beforeEach(() => resetPetLookupCache());

describe("pet lookup", () => {
  it("fetches pet types once (public, cached)", async () => {
    apiClient.get.mockResolvedValue(ok([{ petType: "cat", breedCount: 1 }, { petType: "dog", breedCount: 3 }]));
    expect(await fetchPetTypes()).toEqual(["cat", "dog"]);
    await fetchPetTypes();
    expect(apiClient.get).toHaveBeenCalledTimes(1);
    expect(apiClient.get).toHaveBeenCalledWith("/lookup/pets", { skipAuth: true });
  });

  it("fetches breeds per lower-cased pet type; errors and 'not found' give []", async () => {
    apiClient.get.mockResolvedValueOnce(ok(["Beagle", "Pug"]));
    expect(await fetchPetBreeds("DOG")).toEqual(["Beagle", "Pug"]);
    expect(apiClient.get).toHaveBeenCalledWith("/lookup/petBreeds", { params: { petType: "dog" }, skipAuth: true });
    expect(await fetchPetBreeds("dog")).toEqual(["Beagle", "Pug"]);
    apiClient.get.mockResolvedValueOnce({ data: { response: { status: "error", record: [] } } });
    expect(await fetchPetBreeds("dragon")).toEqual([]);
    apiClient.get.mockRejectedValueOnce(new Error("offline"));
    expect(await fetchPetBreeds("cat")).toEqual([]);
    expect(await fetchPetBreeds("")).toEqual([]);
  });
});
