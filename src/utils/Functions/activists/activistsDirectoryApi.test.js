import { fetchActivists, matchesActivist, normalizeActivist } from "./activistsDirectoryApi";
import { apiClient } from "../Api/apiClient";
import { fetchEntireCollection } from "../Api/fetchEntireCollection";

jest.mock("../Api/apiClient", () => ({
  apiClient: { get: jest.fn() },
  unwrapList: (response) => response?.data?.response?.record || [],
}));
jest.mock("../Api/fetchEntireCollection", () => ({ fetchEntireCollection: jest.fn() }));

const RECORDS = [
  { uid: "a1", fullName: "Asha", verified: true, preferredAnimalType: ["Dogs", "Cats"], skillsAndExpertise: "First aid, Transport", location: { city: "Pune" }, mobile: "98" },
  { uid: "a2", fullName: "Ravi", verified: false },
  { uid: "a3", fullName: "", verified: true },
];

describe("activists directory", () => {
  it("signed out: reads the public route without a token and keeps verified activists only", async () => {
    apiClient.get.mockResolvedValue({ data: { response: { record: RECORDS } } });
    const rows = await fetchActivists({ signedIn: false });
    expect(apiClient.get).toHaveBeenCalledWith("/web/activists", { params: { pageSize: 200 }, skipAuth: true });
    expect(rows.map((r) => r.uid)).toEqual(["a1"]);
  });

  it("signed in: reads /activists (incl. own) with contact details", async () => {
    fetchEntireCollection.mockResolvedValue(RECORDS);
    const [asha] = await fetchActivists({ signedIn: true });
    expect(fetchEntireCollection).toHaveBeenCalledWith("/activists");
    expect(asha.phone).toBe("98");
  });

  it("normalizes lists and filters by text, city and animal", () => {
    const asha = normalizeActivist(RECORDS[0]);
    expect(asha.skills).toEqual(["First aid", "Transport"]);
    expect(matchesActivist(asha, { text: "first aid", city: "", animal: "" })).toBe(true);
    expect(matchesActivist(asha, { text: "", city: "pu", animal: "cats" })).toBe(true);
    expect(matchesActivist(asha, { text: "", city: "Delhi", animal: "" })).toBe(false);
    expect(normalizeActivist(RECORDS[2])).toBeNull();
  });
});
