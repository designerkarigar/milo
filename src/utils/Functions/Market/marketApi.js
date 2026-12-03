import { apiClient, apiErrorMessage, assertOk, responseBody, unwrapFirst, unwrapList } from "../Api/apiClient";
import { fetchEntireCollection } from "../Api/fetchEntireCollection";

/** Backend MARKET_CATALOG_CATEGORIES / MARKET_CATALOG_STATUS with labels. */
export const CATALOG_CATEGORY_LABELS = {
  FOOD: "Food",
  TREATS: "Treats",
  MEDICINE: "Medicine",
  SUPPLEMENTS: "Supplements",
  GROOMING: "Grooming",
  CLOTHING: "Clothing",
  COLLAR_LEASH: "Collars & leashes",
  BEDDING: "Bedding",
  HOME: "Home",
  TOYS: "Toys",
  FEEDING: "Feeding",
  LITTER_WASTE: "Litter & waste",
  ACCESSORIES: "Accessories",
  OTHER: "Other",
};
export const CATALOG_STATUS_LABELS = { ACTIVE: "Listed", OUT_OF_STOCK: "Out of stock", INACTIVE: "Hidden" };

/**
 * Shops (`market`). Shopper reads need sign-in on the dev gateway (no /web/market). Every shop = others' + mine
 * (generic scoping), each with an ACTIVE-only `catalog` + `catalogCount`.
 */
export const fetchShops = async () => (await fetchEntireCollection("/market")).filter((m) => m && !m.removed);

/**
 * One shop with its catalog. The dev gateway has no GET /market/{uid}, so query `?uid=` in both read scopes
 * (mine / everyone else's) and take the matching record.
 */
export const fetchShop = async (uid) => {
  const scopes = await Promise.all(
    [false, true].map((useQueryFilter) =>
      apiClient
        .get("/market", { params: { uid, useQueryFilter } })
        .then(unwrapList)
        .catch(() => [])
    )
  );
  return scopes.flat().find((m) => m?.uid === uid && !m.removed) || null;
};

const results = (response) => {
  const body = responseBody(response) || {};
  return Array.isArray(body.results) ? body.results : [];
};

/** Products across all shops (ACTIVE only). */
export const searchProducts = async (query, { category } = {}) => {
  const q = String(query || "").trim();
  if (q.length < 2) return [];
  const params = { query: q, limit: 50 };
  if (category) params.category = category;
  return results(await apiClient.get("/userOperations/searchMarketCatalog", { params }));
};

/** Shops that carry matching products, geo-ranked when coordinates are given. */
export const searchShopsByItems = async (query, coords) => {
  const q = String(query || "").trim();
  if (q.length < 2) return [];
  const params = { query: q, limit: 30 };
  if (coords?.lat && coords?.long) Object.assign(params, { lat: coords.lat, long: coords.long });
  return results(await apiClient.get("/userOperations/searchMarketByItems", { params }));
};

// ── Catalog management (shop owner / admin) ──────────────────────────────────────────────────────────────────────

const write = async (request, fallback) => {
  try {
    const response = await request();
    assertOk(response, fallback);
    return unwrapFirst(response);
  } catch (err) {
    throw new Error(apiErrorMessage(err, fallback));
  }
};

export const EMPTY_ITEM = { name: "", description: "", brand: "", price: "", category: "", inStock: true, status: "ACTIVE", photos: [] };

// Reads may return the main photo as `profilePhoto` (not in photos[]); keep it first so a save (first = isProfile) keeps it.
const photosForForm = (record) => {
  const others = Array.isArray(record.photos) ? record.photos.filter((p) => p && p.url) : [];
  const cover = typeof record.profilePhoto === "string" ? record.profilePhoto : record.profilePhoto?.url;
  return cover && !others.some((p) => p.url === cover) ? [{ url: cover }, ...others] : others;
};

export const itemToForm = (item = {}) => ({
  name: item.name || "",
  description: item.description || "",
  brand: item.brand || "",
  price: item.price === undefined || item.price === null ? "" : String(item.price),
  category: item.category || "",
  inStock: item.inStock !== false,
  status: item.status || "ACTIVE",
  photos: photosForForm(item),
});

export const validateItem = (form) => {
  const errors = {};
  if (!String(form.name || "").trim()) errors.name = "Required.";
  const price = String(form.price ?? "").trim();
  if (price && (!Number.isFinite(Number(price)) || Number(price) < 0)) errors.price = "Enter a valid price.";
  return errors;
};

/** Body with editable fields only; category/status only when they are known enum values. */
export const buildItemPayload = (form) => {
  const body = { name: String(form.name || "").trim(), description: String(form.description || "").trim(), brand: String(form.brand || "").trim(), inStock: Boolean(form.inStock), currency: "INR" };
  const price = String(form.price ?? "").trim();
  if (price) body.price = Number(price);
  if (CATALOG_CATEGORY_LABELS[form.category]) body.category = form.category;
  if (CATALOG_STATUS_LABELS[form.status]) body.status = form.status;
  if (Array.isArray(form.photos)) body.photos = form.photos.map((p, i) => ({ url: p.url, isProfile: i === 0 }));
  return body;
};

export const listCatalog = async (marketId) => {
  const response = await apiClient.get("/manageMarketCatalog/list", { params: { marketId } });
  const body = responseBody(response);
  if (body?.status === "error" && !/no record/i.test(String(body.message || ""))) throw new Error(body.message || "We couldn't load the catalog.");
  return unwrapList(response).sort((a, b) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0) || String(a.name).localeCompare(String(b.name)));
};
export const createItem = (marketId, form) => write(() => apiClient.post("/manageMarketCatalog/create", { marketId, ...buildItemPayload(form) }), "We couldn't add this product.");
export const updateItem = (uid, form) => write(() => apiClient.put("/manageMarketCatalog/update", { uid, ...buildItemPayload(form) }), "We couldn't save this product.");
export const deleteItem = (uid) => write(() => apiClient.delete("/manageMarketCatalog/delete", { params: { uid } }), "We couldn't delete this product.");

export const formatPrice = (price, currency = "INR") => {
  const n = Number(price);
  if (!Number.isFinite(n)) return "";
  return currency === "INR" ? `₹${n.toLocaleString("en-IN")}` : `${currency} ${n}`;
};
