import { fetchBlockedPets } from "./matchApi";
import { getPets } from "../Pets/getPets";
import { getPetById } from "../Pets/getPetById";

jest.mock("../Api/apiClient", () => ({
  apiClient: {},
  apiErrorMessage: jest.fn(),
  assertOk: jest.fn(),
  responseBody: jest.fn(),
  unwrapList: jest.fn(),
}));
jest.mock("../Pets/getPets", () => ({ getPets: jest.fn() }));
jest.mock("../Pets/getPetById", () => ({ getPetById: jest.fn() }));

describe("fetchBlockedPets", () => {
  it("returns one row per (my pet, blocked pet) and looks each blocked pet up once", async () => {
    getPets.mockResolvedValue([
      { uid: "m1", name: "Rex", blockedPets: ["o1", "gone"] },
      { uid: "m2", name: "Bo", blockedPets: ["o1"] },
      { uid: "m3", name: "Kit" },
    ]);
    getPetById.mockImplementation(async (uid) => {
      if (uid === "gone") throw new Error("not found");
      return { uid, name: "Other" };
    });

    const rows = await fetchBlockedPets();

    expect(rows.map((r) => [r.myPet.uid, r.blockedUid, r.blockedPet && r.blockedPet.name])).toEqual([
      ["m1", "o1", "Other"],
      ["m1", "gone", null],
      ["m2", "o1", "Other"],
    ]);
    expect(getPetById).toHaveBeenCalledTimes(2);
  });

  it("is empty when nothing is blocked", async () => {
    getPets.mockResolvedValue([{ uid: "m1", blockedPets: [] }]);
    expect(await fetchBlockedPets()).toEqual([]);
  });
});
