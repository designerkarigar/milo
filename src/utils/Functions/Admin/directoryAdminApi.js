import { apiClient, apiErrorMessage, assertOk } from "../Api/apiClient";
import { fetchEntireCollection } from "../Api/fetchEntireCollection";
import { itemToForm, updateItem } from "../Market/marketApi";

/**
 * Admin tables for directories that had no dashboard view: activists and pet shops (market).
 * Config-driven: `columns` are [header, (record) => text]; `search` lists the text the filter matches.
 * Verification uses PUT /admin/verify/{type}?uid&verified[&reason] (the owner is notified; a reason is sent on reject).
 */
const list = (v) => (Array.isArray(v) ? v.filter(Boolean).join(", ") : v || "");
const place = (r) => [r.location?.city, r.location?.state].filter(Boolean).join(", ");

export const ADMIN_DIRECTORIES = {
  activists: {
    title: "Activists",
    collection: "/activists",
    verifyType: "activists",
    name: (r) => r.fullName || "—",
    columns: [
      ["Phone", (r) => r.mobile || "—"],
      ["City", place],
      ["Animals", (r) => list(r.preferredAnimalType) || "—"],
      ["Availability", (r) => list(r.availability) || "—"],
      ["Emergency help", (r) => (r.emergencyResponseWillingness === undefined ? "—" : String(r.emergencyResponseWillingness))],
    ],
    search: (r) => [r.fullName, r.mobile, r.email, place(r), list(r.skillsAndExpertise)],
    detail: (r) => [
      ["About", r.aboutUs],
      ["Skills", list(r.skillsAndExpertise)],
      ["Past rescues", r.pastRescueExperience],
      ["Transport", list(r.modeOfTransport)],
      ["ID proof", r.idProof ? "on file" : "missing"],
    ],
  },
  market: {
    title: "Pet shops",
    collection: "/market",
    verifyType: "market",
    name: (r) => r.name || "—",
    columns: [
      ["Phone", (r) => r.mobile || "—"],
      ["City", place],
      ["Store", (r) => list(r.storeType) || "—"],
      ["Products", (r) => (Number.isFinite(r.catalogCount) ? `${r.catalogCount} listed` : "—")],
    ],
    search: (r) => [r.name, r.mobile, r.email, place(r), list(r.brands), list(r.productCategories)],
    detail: (r) => [
      ["Categories", list(r.productCategories)],
      ["Brands", list(r.brands)],
      ["Payments", list(r.acceptedPayment)],
      ["Open", list(r.daysOfOperation)],
    ],
    hasCatalog: true, // full catalog (every status) via /manageMarketCatalog/list — owner-or-admin
  },
};

export const fetchDirectory = async (key) =>
  (await fetchEntireCollection(ADMIN_DIRECTORIES[key].collection)).filter((r) => r?.uid && !r.removed).sort((a, b) => Number(b.crdt || 0) - Number(a.crdt || 0));

export const matchesSearch = (key, record, text) => {
  const needle = String(text || "").trim().toLowerCase();
  if (!needle) return true;
  return ADMIN_DIRECTORIES[key].search(record).some((v) => String(v || "").toLowerCase().includes(needle));
};

/** Admin hides (INACTIVE) or re-lists (ACTIVE) a catalog item, keeping its other fields. */
export const setCatalogItemListed = (item, listed) => updateItem(item.uid, { ...itemToForm(item), status: listed ? "ACTIVE" : "INACTIVE" });

export const setVerified = async (key, uid, verified, reason) => {
  const params = { uid, verified: String(Boolean(verified)) };
  if (!verified && String(reason || "").trim()) params.reason = String(reason).trim();
  try {
    const response = await apiClient.put(`/admin/verify/${ADMIN_DIRECTORIES[key].verifyType}`, null, { params });
    assertOk(response, "We couldn't update verification.");
  } catch (err) {
    throw new Error(apiErrorMessage(err, "We couldn't update verification."));
  }
};
