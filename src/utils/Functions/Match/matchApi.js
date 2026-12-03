import { apiClient, apiErrorMessage, assertOk, responseBody, unwrapList } from "../Api/apiClient";
import { getPets } from "../Pets/getPets";
import { getPetById } from "../Pets/getPetById";
import { forEachWithConcurrency } from "../Others/forEachWithConcurrency";

/** Match request statuses (backend PET_MATCH_STATUS). */
export const MATCH_STATUS = {
  INITIATED: "INITIATED",
  ACCEPTED: "ACCEPTED",
  REJECTED: "REJECTED",
  CANCELED: "CANCELED",
  CONFIRMED: "CONFIRMED",
  COMPLETED: "COMPLETED",
  EXPIRED: "EXPIRED",
  IN_PROGRESS: "IN_PROGRESS",
};

const isBlankParam = (value) =>
  value === null || value === undefined || (typeof value === "string" && value.trim() === "");

/** Runs a write and turns HTTP-200 `status:"error"` replies into thrown Errors with the backend message. */
const write = async (request, fallbackMessage) => {
  try {
    const response = await request();
    assertOk(response, fallbackMessage);
    return responseBody(response);
  } catch (err) {
    throw new Error(apiErrorMessage(err, fallbackMessage));
  }
};

/**
 * Pets suggested for matching. `forPetUid` = the user's pet they are matching as
 * (backend reads it from `uid`; defaults to the user's first pet).
 */
export const findMatchPets = async ({ forPetUid, pageNo = 1, pageSize = 10, petType, gender, breed, age, weight } = {}) => {
  const optional = Object.entries({ uid: forPetUid, petType, gender, breed, age, weight }).reduce(
    (acc, [key, value]) => (isBlankParam(value) ? acc : { ...acc, [key]: value }),
    {}
  );
  const response = await apiClient.get("/match/find", {
    params: { useQueryFilter: true, pageNo, pageSize, ...optional },
  });
  return unwrapList(response);
};

/** ♥ — ask the other pet's owner for a match. Fails if one was sent for the same pair in the last 30 days. */
export const sendMatchRequest = (fromPetUid, toPetUid) =>
  write(() => apiClient.post("/match/sendRequest", { fromPetUID: fromPetUid, toPetUID: toPetUid }), "Could not send the match request.");

/** ✕ — not interested; the pet is excluded from future suggestions for this pet. */
export const markNotInterested = (fromPetUid, toPetUid) =>
  write(() => apiClient.put("/match/noMatch", { fromPetUID: fromPetUid, toPetUID: toPetUid }), "Could not save your choice.");

export const acceptMatchRequest = (matchUid) =>
  write(() => apiClient.put("/match/acceptRequest", { uid: matchUid }), "Could not accept the request.");

export const rejectMatchRequest = (matchUid) =>
  write(() => apiClient.put("/match/rejectRequest", { uid: matchUid }), "Could not decline the request.");

export const cancelMatchRequest = (matchUid) =>
  write(() => apiClient.put("/match/cancelRequest", { uid: matchUid }), "Could not withdraw the request.");

/** Backend MATCH_COMMENTS_CONFIG.MAX_LENGTH. */
export const MATCH_NOTE_MAX_LENGTH = 500;

/**
 * My note on a match request (PUT /match/updateComments): the requester writes `initiaterComments`, the other pet's
 * owner `followerComments`; each side can only write its own. Notes can be changed but not cleared.
 */
export const saveMatchNote = (matchUid, iSent, note) => {
  const text = String(note || "").trim();
  if (!text) return Promise.reject(new Error("Write a note first."));
  if (text.length > MATCH_NOTE_MAX_LENGTH) return Promise.reject(new Error(`Keep the note under ${MATCH_NOTE_MAX_LENGTH} characters.`));
  const field = iSent ? "initiaterComments" : "followerComments";
  return write(() => apiClient.put("/match/updateComments", { uid: matchUid, [field]: text }), "Could not save your note.");
};

/** { mine, theirs } notes of a request from the signed-in user's side. */
export const matchNotes = (request, iSent) => ({
  mine: String((iSent ? request?.initiaterComments : request?.followerComments) || ""),
  theirs: String((iSent ? request?.followerComments : request?.initiaterComments) || ""),
});

/** Hide `blockedPetUid` from `fromPetUid`'s matching for good (or undo with `unblockPetForMatching`). */
export const blockPetForMatching = (fromPetUid, blockedPetUid) =>
  write(() => apiClient.put("/match/block", { fromPetUID: fromPetUid, blockedPets: blockedPetUid }), "Could not block this pet.");

export const unblockPetForMatching = (fromPetUid, blockedPetUid) =>
  write(() => apiClient.put("/match/unblock", { fromPetUID: fromPetUid, blockedPets: blockedPetUid }), "Could not unblock this pet.");

/**
 * Pets the signed-in user has blocked from matching, one row per (my pet, blocked pet) pair:
 * `{ myPet, blockedUid, blockedPet }`. Each pet stores its own `blockedPets` uid list; the blocked pets are looked up
 * by uid (`blockedPet` is null when that pet no longer exists — it can still be unblocked).
 */
export const fetchBlockedPets = async () => {
  const myPets = await getPets();
  const pairs = myPets.flatMap((myPet) =>
    (Array.isArray(myPet.blockedPets) ? myPet.blockedPets : []).filter(Boolean).map((blockedUid) => ({ myPet, blockedUid }))
  );
  const details = new Map();
  await forEachWithConcurrency([...new Set(pairs.map((p) => p.blockedUid))], 4, async (uid) => {
    details.set(uid, await getPetById(uid).catch(() => null));
  });
  return pairs.map((pair) => ({ ...pair, blockedPet: details.get(pair.blockedUid) || null }));
};

/** Turn a pet's visibility in other users' match suggestions on or off. */
export const setMatchingDiscovery = (petUid, enabled) =>
  write(
    () => apiClient.put(enabled ? "/match/enable" : "/match/disable", { uid: petUid }),
    "Could not update matching preference."
  );

const MATCH_LIST_PATHS = { received: "/match/received", sent: "/match/sent", all: "/match/matches" };

/**
 * Match requests for the signed-in user. `kind`: "received" | "sent" | "all".
 * Each record embeds `fromPet`, `toPet`, `fromUser`, `toUser`. The service layer renames the
 * matching service's `records` to `record`; an empty list comes back as `status:"error"` +
 * "No records found" with `record: []`, which unwraps to []. Newest first.
 */
export const fetchMatchRequests = async (kind = "all") => {
  const path = MATCH_LIST_PATHS[kind];
  if (!path) throw new Error(`Unknown match list: ${kind}`);
  const response = await apiClient.get(path, { params: { pageSize: 100 } });
  return [...unwrapList(response)].sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
};
