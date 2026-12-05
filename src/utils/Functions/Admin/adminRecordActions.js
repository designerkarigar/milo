import { apiClient, apiErrorMessage, assertOk } from "../Api/apiClient";
import { updatePlace } from "../places/updatePlace";

/**
 * Admin row actions for the Master Controls lists (verify / unverify / delete), one config per list type.
 *
 * - Verification: PUT /admin/verify/{verifyType}?uid&verified[&reason]. The owner is notified; `reason` goes to them
 *   when a listing is unverified. Places are approved through `status` instead (PUBLISHED ↔ PENDING_REVIEW, managePlaces).
 * - Delete: DELETE {byIdPath}/{uid}. For these listing tables the server SOFT-removes (DB_REMOVABLE_SERVICE_TABLES):
 *   the record is kept with removed=true, lists and search hide it, and its future bookings are cancelled with the
 *   customers notified. Places use DELETE /managePlaces/delete?uid. Owner-or-admin is enforced server-side.
 * - byIdPath: `/crud/{collection}` where the gateway has no `/{collection}/{uid}` route (see listingsApi byIdPath).
 */
const PLACE_STATUS = { PUBLISHED: "PUBLISHED", PENDING: "PENDING_REVIEW" };

export const ADMIN_RECORD_TYPES = {
  vets: { noun: "vet", verifyType: "vets", byIdPath: "/vets" },
  creche: { noun: "creche", verifyType: "creches", byIdPath: "/creches" },
  serviceProviders: { noun: "service provider", verifyType: "services", byIdPath: "/services" },
  ngo: { noun: "NGO", verifyType: "ngo", byIdPath: "/ngo" },
  activists: { noun: "activist", verifyType: "activists", byIdPath: "/crud/activists" },
  market: { noun: "pet shop", verifyType: "market", byIdPath: "/crud/market" },
  places: { noun: "place", places: true },
  placesPending: { noun: "place", places: true },
};

export const hasRecordActions = (type) => Boolean(ADMIN_RECORD_TYPES[type]);

export const isRecordVerified = (type, row) =>
  ADMIN_RECORD_TYPES[type]?.places ? row?.status === PLACE_STATUS.PUBLISHED : row?.verified === true || row?.verified === "true";

/** The fields a successful (un)verify changes, for updating the row on screen without reloading the list. */
export const verifiedPatch = (type, verified) =>
  ADMIN_RECORD_TYPES[type]?.places ? { status: verified ? PLACE_STATUS.PUBLISHED : PLACE_STATUS.PENDING } : { verified: Boolean(verified) };

/** Unverify asks for a reason (sent to the owner) except for places, whose status change carries none. */
export const asksReasonOnUnverify = (type) => !ADMIN_RECORD_TYPES[type]?.places;

export const setRecordVerified = async (type, uid, verified, reason = "") => {
  const config = ADMIN_RECORD_TYPES[type];
  if (config.places) {
    await updatePlace(uid, verifiedPatch(type, verified));
    return;
  }
  const params = { uid, verified: String(Boolean(verified)) };
  if (!verified && String(reason || "").trim()) params.reason = String(reason).trim();
  const fallback = "We couldn't update verification.";
  try {
    assertOk(await apiClient.put(`/admin/verify/${config.verifyType}`, null, { params }), fallback);
  } catch (err) {
    throw new Error(apiErrorMessage(err, fallback));
  }
};

export const removeRecord = async (type, uid) => {
  const config = ADMIN_RECORD_TYPES[type];
  const fallback = `We couldn't delete this ${config.noun}.`;
  try {
    const response = config.places
      ? await apiClient.delete("/managePlaces/delete", { params: { uid } })
      : await apiClient.delete(`${config.byIdPath}/${encodeURIComponent(uid)}`);
    assertOk(response, fallback);
  } catch (err) {
    throw new Error(apiErrorMessage(err, fallback));
  }
};
