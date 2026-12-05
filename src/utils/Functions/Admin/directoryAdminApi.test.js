import { ADMIN_DIRECTORIES, fetchDirectory, matchesSearch, setCatalogItemListed } from "./directoryAdminApi";
import { fetchEntireCollection } from "../Api/fetchEntireCollection";
import { itemToForm, updateItem } from "../Market/marketApi";

jest.mock("../Api/fetchEntireCollection", () => ({ fetchEntireCollection: jest.fn() }));
jest.mock("../Market/marketApi", () => ({ itemToForm: jest.fn(), updateItem: jest.fn() }));

beforeEach(() => jest.clearAllMocks());

const activist = {
  uid: "a1", fullName: "Asha", mobile: "99", email: "asha@x", location: { city: "Pune", state: "MH" },
  preferredAnimalType: ["Dogs", null, "Cats"], availability: "Weekends", emergencyResponseWillingness: false,
  skillsAndExpertise: ["First aid"], modeOfTransport: ["Bike"], idProof: "s3://id",
};

describe("directory config", () => {
  it("activist columns, detail and name", () => {
    const d = ADMIN_DIRECTORIES.activists;
    expect(d.name(activist)).toBe("Asha");
    expect(d.name({})).toBe("—");
    expect(d.columns.map(([h, f]) => [h, f(activist)])).toEqual([
      ["Phone", "99"], ["City", "Pune, MH"], ["Animals", "Dogs, Cats"], ["Availability", "Weekends"], ["Emergency help", "false"],
    ]);
    expect(d.columns.map(([, f]) => f({}))).toEqual(["—", "", "—", "—", "—"]);
    expect(d.detail(activist)).toContainEqual(["ID proof", "on file"]);
    expect(d.detail({})).toContainEqual(["ID proof", "missing"]);
  });

  it("market columns and detail", () => {
    const d = ADMIN_DIRECTORIES.market;
    const shop = { name: "Paws", storeType: ["Retail"], catalogCount: 3, brands: ["A"], productCategories: ["FOOD"] };
    expect(d.name(shop)).toBe("Paws");
    expect(d.name({})).toBe("—");
    expect(d.columns.map(([, f]) => f(shop))).toEqual(["—", "", "Retail", "3 listed"]);
    expect(d.columns.map(([, f]) => f({}))).toEqual(["—", "", "—", "—"]);
    expect(d.detail(shop)).toContainEqual(["Brands", "A"]);
  });
});

it("fetchDirectory drops removed/uid-less records, newest first", async () => {
  fetchEntireCollection.mockResolvedValue([{ uid: "a", crdt: 1 }, { uid: "b", crdt: 5 }, { uid: "c", removed: true }, {}, null, { uid: "d" }]);
  await expect(fetchDirectory("market")).resolves.toEqual([{ uid: "b", crdt: 5 }, { uid: "a", crdt: 1 }, { uid: "d" }]);
  expect(fetchEntireCollection).toHaveBeenCalledWith("/market");
});

it("matchesSearch is case-insensitive over the configured fields; blank matches all", () => {
  expect(matchesSearch("activists", activist, " FIRST ")).toBe(true);
  expect(matchesSearch("activists", activist, "pune")).toBe(true);
  expect(matchesSearch("activists", activist, "goa")).toBe(false);
  expect(matchesSearch("activists", activist, "")).toBe(true);
  expect(matchesSearch("market", { brands: ["Royal"] }, "roy")).toBe(true);
});

it("setCatalogItemListed keeps the item's fields and flips status", async () => {
  itemToForm.mockImplementation((i) => ({ name: i.name, status: i.status }));
  setCatalogItemListed({ uid: "i1", name: "K", status: "ACTIVE" }, false);
  expect(itemToForm).toHaveBeenCalled();
  expect(updateItem).toHaveBeenCalledWith("i1", { name: "K", status: "INACTIVE" });
  setCatalogItemListed({ uid: "i1", name: "K" }, true);
  expect(updateItem).toHaveBeenLastCalledWith("i1", { name: "K", status: "ACTIVE" });
});
