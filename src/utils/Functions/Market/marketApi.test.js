import {
  buildItemPayload,
  createItem,
  deleteItem,
  fetchShop,
  fetchShops,
  formatPrice,
  itemToForm,
  listCatalog,
  searchProducts,
  searchShopsByItems,
  updateItem,
  validateItem,
} from "./marketApi";
import { apiClient } from "../Api/apiClient";
import { fetchEntireCollection } from "../Api/fetchEntireCollection";
import { errorResponse, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../Api/fetchEntireCollection", () => ({ fetchEntireCollection: jest.fn() }));

beforeEach(() => jest.clearAllMocks());

describe("shops", () => {
  it("lists shops without removed ones", async () => {
    fetchEntireCollection.mockResolvedValue([{ uid: "m1" }, { uid: "m2", removed: true }, null]);
    await expect(fetchShops()).resolves.toEqual([{ uid: "m1" }]);
    expect(fetchEntireCollection).toHaveBeenCalledWith("/market");
  });

  it("one shop: looks in both read scopes and ignores failures and removed shops", async () => {
    apiClient.get.mockImplementation((_url, { params }) =>
      params.useQueryFilter ? Promise.resolve(okResponse([{ uid: "m1", name: "Paws" }])) : Promise.reject(new Error("x"))
    );
    await expect(fetchShop("m1")).resolves.toEqual({ uid: "m1", name: "Paws" });
    apiClient.get.mockResolvedValue(okResponse([{ uid: "m1", removed: true }, { uid: "other" }]));
    await expect(fetchShop("m1")).resolves.toBeNull();
  });

  it("product and shop search need 2+ characters; coordinates and category are optional", async () => {
    await expect(searchProducts(" a ")).resolves.toEqual([]);
    await expect(searchShopsByItems("a")).resolves.toEqual([]);
    expect(apiClient.get).not.toHaveBeenCalled();
    apiClient.get.mockResolvedValue(okResponse(undefined, { results: [{ uid: "i1" }] }));
    await expect(searchProducts(" food ", { category: "FOOD" })).resolves.toEqual([{ uid: "i1" }]);
    expect(apiClient.get).toHaveBeenLastCalledWith("/userOperations/searchMarketCatalog", { params: { query: "food", limit: 50, category: "FOOD" } });
    await searchShopsByItems("food", { lat: 18.5, long: 73.8 });
    expect(apiClient.get).toHaveBeenLastCalledWith("/userOperations/searchMarketByItems", { params: { query: "food", limit: 30, lat: 18.5, long: 73.8 } });
    apiClient.get.mockResolvedValue(okResponse([]));
    await expect(searchProducts("food")).resolves.toEqual([]);
  });
});

describe("catalog items", () => {
  it("form from a stored item keeps the cover photo first", () => {
    expect(itemToForm({ name: "Kibble", price: 0, inStock: false, profilePhoto: { url: "c" }, photos: [{ url: "a" }, {}] }))
      .toEqual({ name: "Kibble", description: "", brand: "", price: "0", category: "", inStock: false, status: "ACTIVE", photos: [{ url: "c" }, { url: "a" }] });
    expect(itemToForm().price).toBe("");
    expect(itemToForm({ profilePhoto: "a", photos: [{ url: "a" }] }).photos).toEqual([{ url: "a" }]);
  });

  it("validates name and a non-negative price", () => {
    expect(validateItem({ name: " ", price: "-1" })).toEqual({ name: "Required.", price: "Enter a valid price." });
    expect(validateItem({ name: "x", price: "abc" })).toEqual({ price: "Enter a valid price." });
    expect(validateItem({ name: "x", price: "" })).toEqual({});
  });

  it("payload: editable fields only, enums only when known, INR", () => {
    expect(buildItemPayload({ name: " K ", price: "199.5", category: "FOOD", status: "OUT_OF_STOCK", inStock: 0, photos: [{ url: "a" }, { url: "b" }], marketId: "evil" }))
      .toEqual({ name: "K", description: "", brand: "", inStock: false, currency: "INR", price: 199.5, category: "FOOD", status: "OUT_OF_STOCK", photos: [{ url: "a", isProfile: true }, { url: "b", isProfile: false }] });
    const body = buildItemPayload({ name: "K", category: "WEAPONS", status: "DELETED", price: "" });
    expect(body).not.toHaveProperty("category");
    expect(body).not.toHaveProperty("status");
    expect(body).not.toHaveProperty("price");
  });

  it("list: sorted by sortOrder then name; 'no record' is empty; other errors throw", async () => {
    apiClient.get.mockResolvedValue(okResponse([{ name: "b", sortOrder: 1 }, { name: "a", sortOrder: 1 }, { name: "z" }]));
    await expect(listCatalog("m1")).resolves.toEqual([{ name: "z" }, { name: "a", sortOrder: 1 }, { name: "b", sortOrder: 1 }]);
    expect(apiClient.get).toHaveBeenCalledWith("/manageMarketCatalog/list", { params: { marketId: "m1" } });
    apiClient.get.mockResolvedValue(errorResponse("No Record found"));
    await expect(listCatalog("m1")).resolves.toEqual([]);
    apiClient.get.mockResolvedValue(errorResponse("Not your market"));
    await expect(listCatalog("m1")).rejects.toThrow("Not your market");
  });

  it("create / update / delete call manageMarketCatalog; errors surface", async () => {
    apiClient.post.mockResolvedValue(okResponse({ uid: "i1" }));
    apiClient.put.mockResolvedValue(okResponse({ uid: "i1" }));
    apiClient.delete.mockResolvedValue(okResponse(null));
    await expect(createItem("m1", { name: "K" })).resolves.toEqual({ uid: "i1" });
    expect(apiClient.post.mock.calls[0][1]).toMatchObject({ marketId: "m1", name: "K" });
    await updateItem("i1", { name: "K2" });
    expect(apiClient.put.mock.calls[0]).toEqual(["/manageMarketCatalog/update", expect.objectContaining({ uid: "i1", name: "K2" })]);
    await deleteItem("i1");
    expect(apiClient.delete).toHaveBeenCalledWith("/manageMarketCatalog/delete", { params: { uid: "i1" } });
    apiClient.post.mockResolvedValue(errorResponse(""));
    await expect(createItem("m1", { name: "K" })).rejects.toThrow("We couldn't add this product.");
  });

  it("formats prices", () => {
    expect(formatPrice(125000)).toBe("₹1,25,000");
    expect(formatPrice("12", "USD")).toBe("USD 12");
    expect(formatPrice("abc")).toBe("");
  });
});
