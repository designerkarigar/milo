import { apiClient, responseBody } from "../Api/apiClient";
import { fetchEntireCollection } from "../Api/fetchEntireCollection";
import { fetchMyListings, listingName } from "../Listings/listingsApi";

/** Status buckets (same as backend providerSummary). */
export const BOOKING_BUCKETS = [
  { key: "pending", label: "New", statuses: ["CREATED"] },
  { key: "confirmed", label: "Confirmed", statuses: ["CONFIRMED", "APPROVED"] },
  { key: "inProgress", label: "In progress", statuses: ["IN_PROGRESS"] },
  { key: "completed", label: "Completed", statuses: ["COMPLETED"] },
  { key: "cancelled", label: "Cancelled", statuses: ["CANCELED", "REJECTED", "EXPIRED", "NO_SHOW"] },
];

/** Listing types customers can book (same as providerSummary: vets / creches / services / ngo). */
export const BOOKABLE_LISTING_TYPES = ["vets", "creches", "services", "ngo"];

export const bucketOf = (status) => BOOKING_BUCKETS.find((b) => b.statuses.includes(status))?.key || "pending";

/** Actions a provider can take from each status (mirrors backend BOOKING_STATUS_TRANSITIONS). */
export const PROVIDER_ACTIONS = {
  CREATED: [
    { status: "CONFIRMED", label: "Confirm", tone: "primary" },
    { status: "REJECTED", label: "Decline", tone: "danger" },
  ],
  CONFIRMED: [
    { status: "IN_PROGRESS", label: "Start", tone: "ghost" },
    { status: "COMPLETED", label: "Mark completed", tone: "primary" },
    { status: "NO_SHOW", label: "No-show", tone: "ghost" },
    { status: "CANCELED", label: "Cancel", tone: "danger" },
  ],
  APPROVED: [
    { status: "IN_PROGRESS", label: "Start", tone: "ghost" },
    { status: "COMPLETED", label: "Mark completed", tone: "primary" },
    { status: "CANCELED", label: "Cancel", tone: "danger" },
  ],
  IN_PROGRESS: [
    { status: "COMPLETED", label: "Mark completed", tone: "primary" },
    { status: "CANCELED", label: "Cancel", tone: "danger" },
  ],
};

const isUnsupported = (body) => body?.status === "error" && /unsupported operation/i.test(String(body.message || ""));
const emptyCounts = () => ({ total: 0, pending: 0, confirmed: 0, inProgress: 0, completed: 0, cancelled: 0 });

/**
 * Fallback (backends without providerSummary/providerBookings): bookings I received via the generic read scope
 * (own OR serviceOwner = me). `useQueryFilter=true` drops records whose userName is mine (e.g. booking my own listing),
 * so both scopes are merged — the same pattern as fetchEntireCollection.
 */
const fetchReceivedBookings = async () => {
  const me = localStorage.getItem("username");
  const rows = await fetchEntireCollection("/bookings", { keyOf: (b) => b?.uid });
  return rows.filter((b) => b && b.serviceOwner && b.serviceOwner === me);
};

/**
 * My bookable listings with counts per bucket. Uses GET /manageBookings/providerSummary; when the deployed backend
 * doesn't have it yet ("Unsupported operation"), builds the same shape from my listings + received bookings.
 */
export const fetchProviderSummary = async () => {
  const body = responseBody(await apiClient.get("/manageBookings/providerSummary"));
  if (!isUnsupported(body)) {
    if (body?.status === "error") throw new Error(body.message || "We couldn't load your services.");
    return { listings: Array.isArray(body?.record) ? body.record : [], legacy: false };
  }
  const [listings, bookings] = await Promise.all([fetchMyListings(), fetchReceivedBookings()]);
  return {
    legacy: true,
    bookings,
    listings: listings.filter(({ type }) => BOOKABLE_LISTING_TYPES.includes(type)).map(({ type, record }) => {
      const counts = emptyCounts();
      bookings.filter((b) => b.serviceUID === record.uid).forEach((b) => {
        counts.total += 1;
        counts[bucketOf(b.bookingStatus)] += 1;
      });
      return { serviceType: type, serviceUID: record.uid, name: listingName(type, record), verified: record.verified === true, counts };
    }),
  };
};

/** Bookings received by one listing, newest first. `legacyBookings` = fallback data from fetchProviderSummary. */
export const fetchListingBookings = async ({ serviceType, serviceUID }, legacyBookings) => {
  if (legacyBookings) {
    return legacyBookings.filter((b) => b.serviceUID === serviceUID).sort((a, b) => Number(b.crdt || 0) - Number(a.crdt || 0));
  }
  const body = responseBody(await apiClient.get("/manageBookings/providerBookings", { params: { serviceType, serviceUID, pageSize: 100 } }));
  if (body?.status === "error") throw new Error(body.message || "We couldn't load bookings.");
  return Array.isArray(body?.record) ? body.record : [];
};
