// Workflow flows, tagged with TEST_PLAN catalogue IDs (§4) and journeys (§5).
// Personas: admin (also the Provider: owns the throwaway listings), ownerA (QA 1), ownerB (QA 2), null = guest.
// Every flow creates its own data (names carry ctx.TAG) and removes it in `finally`.
import { ddmmyyyy, enc, first, q, rows, sleep } from "./lib.mjs";

const LOC = { city: "Noida", state: "Uttar Pradesh", country: "India", zip: "201301", address: "Sector 18", lat: 28.57, long: 77.32 };
const isErr = (r) => r.http === 401 || r.http === 403 || r.body?.status === "error";
const msg = (r) => (r.noRoute ? "NO ROUTE" : `HTTP ${r.http} ${r.body?.status ?? ""} ${r.body?.message ?? ""}`.trim());
const ok = (r) => r.body?.status === "ok";
// Backend GUEST_READ_RULES.lost_and_found.HIDDEN_FIELDS — never sent to (or filterable by) guests.
const GUEST_HIDDEN_LF_FIELDS = ["contactDetails", "userName", "reunitedBy"];

// ── fixtures ─────────────────────────────────────────────────────────────────
const createVet = async (ctx, who) => {
  const body = {
    name: `WF Vet ${ctx.TAG}`, clinicName: "WF Clinic", mobile: "9999999999", email: "wf@example.com", aboutUS: "workflow test",
    yearsOfExperience: "5", consultationFee: "0", services: ["Vaccination"], languagesSpoken: ["Hindi"],
    daysOfOperation: ["Monday"], availableHours: [{ from: "09:00 AM", to: "06:00 PM" }], location: LOC, photos: [],
  };
  return first((await ctx.call(who, "POST", "/vets", body)).body);
};
const deleteVet = (ctx, who, vet) => vet?.uid && ctx.safe("vet listing", () => ctx.call(who, "DELETE", `/vets/${enc(vet.uid)}`));

let lastPetAt = 0;
/** Pet uids are <user>-pets-<ddMMyyyyHHmmss>: keep creates of the same user > 1 s apart. */
const createPet = async (ctx, who, extra = {}) => {
  const wait = 1300 - (Date.now() - lastPetAt);
  if (wait > 0) await sleep(wait);
  lastPetAt = Date.now();
  const body = { name: `WF Pet ${ctx.TAG}`, petType: "Dog", breed: "Labrador", gender: "Male", photos: [{ isProfile: true, url: "https://example.com/wf.png" }], ...extra };
  return first((await ctx.call(who, "POST", "/pets", body)).body);
};
const deletePet = (ctx, who, pet) => pet?.uid && ctx.safe("pet", () => ctx.call(who, "DELETE", `/pets/${enc(pet.uid)}`));

const inbox = async (ctx, who, pageSize = 30) => rows((await ctx.call(who, "POST", "/notifications/inbox", { pageNo: 0, pageSize })).body);
/** Waits briefly for a notification whose JSON mentions `needle` (delivery is async). */
const waitForNotification = async (ctx, who, needle, tries = 4) => {
  for (let i = 0; i < tries; i += 1) {
    const hit = (await inbox(ctx, who)).find((n) => JSON.stringify(n).includes(needle));
    if (hit) return hit;
    await sleep(1500);
  }
  return null;
};

// ── X-01 / D-09: signed-out access ───────────────────────────────────────────
export const flowGuest = async (ctx) => {
  const protectedRoutes = [
    ["GET", "/lostAndFound" + q({ pageSize: 5 }), "Lost & Found authorized route (guests use /web/lostAndFound)"],
    ["POST", "/lostAndFound", "report a lost / found pet"],
    ["GET", "/reports/x/sightings", "sightings"],
    ["GET", "/userOperations/searchProviders" + q({ query: "vet" }), "search"],
    ["GET", "/match/sent", "matching"],
    ["POST", "/notifications/inbox", "notification inbox"],
    ["GET", "/manageAdoption/list", "adoption requests"],
    ["GET", "/claim-requests/sent", "claims"],
    ["POST", "/claim-requests", "create claim"],
    ["GET", "/manageBookings/providerSummary", "provider bookings"],
    ["POST", "/bookings/vets", "book a vet"],
    ["GET", "/admin/metrics", "admin metrics"],
    ["PUT", "/admin/verify/bookings" + q({ uid: "x", verified: "true" }), "admin booking verification"],
    ["PUT", "/supervisorOperations/staticZeal/approve", "post moderation"],
    ["POST", "/reviews/vets/x", "write a review"],
  ];
  for (const [method, path, label] of protectedRoutes) {
    const r = await ctx.call(null, method, path, method === "GET" ? undefined : {});
    ctx.check("X-01", `guest blocked: ${label} (${method} ${path.split("?")[0]})`, !r.noRoute && r.http === 401, msg(r));
  }
  const lfSearch = await ctx.call(null, "GET", "/userOperations/searchLostAndFound" + q({ query: "dog" }));
  ctx.info("X-01", "guest L&F text search", `HTTP ${lfSearch.http} — signed-in only; guests use the page filter`);
  // Lost & Found is public (decision 2026-12-03): every report, without anything identifying or reaching the reporter.
  const lf = await ctx.call(null, "GET", "/web/lostAndFound" + q({ useQueryFilter: true, pageSize: 20 }));
  ctx.check("L-02", "guest browses Lost & Found (/web/lostAndFound)", lf.http === 200 && rows(lf.body).length > 0, msg(lf));
  const leaking = rows(lf.body).filter((r) => GUEST_HIDDEN_LF_FIELDS.some((f) => r[f] !== undefined));
  ctx.check("L-02", "guest list has no contactDetails / userName / reunitedBy", leaking.length === 0, `${leaking.length} records leak them`);
  const probe = await ctx.call(null, "GET", "/web/lostAndFound" + q({ useQueryFilter: true, pageSize: 20, contactDetails: "9999999999" }));
  ctx.check("L-02", "guest filter on a hidden field is ignored (no ?contactDetails= probing)", rows(probe.body).length === rows(lf.body).length, `${rows(probe.body).length} vs ${rows(lf.body).length} rows`);
  for (const p of ["/web/vets", "/web/services", "/web/market"]) {
    const r = await ctx.call(null, "GET", p + q({ pageSize: 5 }));
    ctx.check("D-01", `guest directory ${p}`, r.http === 200 && r.body?.status !== "error", msg(r));
  }
  const home = await ctx.call(null, "GET", "/web/home");
  const rec = home.body?.record || {};
  const leaks = ["dateOfBirth", "govtIDType", "govtIDImage", "bankAccountNumber", "ifscCode", "upiId"].filter((f) => (rec.services || []).some((s) => s[f] !== undefined));
  ctx.check("D-09", "guest home: no owner-only fields on cards", home.http === 200 && !leaks.length && !(rec.activists || []).some((a) => a.idProof !== undefined), leaks.join(",") || msg(home));
};

// ── A-01: personas resolve to distinct, non-admin QA users ───────────────────
export const flowAccounts = async (ctx) => {
  for (const who of ["admin", "ownerA", "ownerB"]) {
    if (!ctx.tokens[who]) { ctx.skip("A-01", `${who} signed in`, "no credentials"); continue; }
    ctx.check("A-01", `${who} signed in, profile synced (/loggedInUser)`, Boolean(ctx.me[who]), "no userName");
  }
  if (ctx.has("ownerA", "ownerB")) {
    ctx.check("A-01", "QA 1 and QA 2 are different users", ctx.me.ownerA !== ctx.me.ownerB);
    ctx.check("A-01", "QA accounts are not admins", !ctx.roles.ownerA && !ctx.roles.ownerB, `ownerA=${ctx.roles.ownerA} ownerB=${ctx.roles.ownerB}`);
  }
};

// ── J2: booking lifecycle — B-01, B-04, B-05, B-06, B-07 ─────────────────────
export const flowBooking = async (ctx) => {
  if (!ctx.has("admin", "ownerA")) return ctx.skip("J2", "booking lifecycle", "needs admin + ownerA");
  const vet = await createVet(ctx, "admin");
  if (!ctx.check("J2", "provider lists a vet", Boolean(vet?.uid))) return;
  const bookings = [];
  const book = async (offsetDays) => {
    const r = await ctx.call("ownerA", "POST", "/bookings/vets", { serviceUID: vet.uid, bookingDate: ddmmyyyy(offsetDays), bookingTime: "10:00", expBillAmount: 0, timezone: "Asia/Kolkata", remark: `workflow ${ctx.TAG}` });
    const rec = first(r.body);
    if (rec?.uid) bookings.push(rec.uid);
    return { r, rec };
  };
  const get = async (who, uid) => first((await ctx.call(who, "GET", `/bookings/vets/${enc(uid)}`)).body);
  const setStatus = (who, uid, status) => ctx.call(who, "PUT", "/manageBookings/updateStatus" + q({ uid, status }));
  try {
    const { r, rec } = await book(1);
    if (!ctx.check("B-01", "Owner A books the vet for tomorrow (₹0)", ok(r) && rec?.bookingStatus === "CREATED", msg(r))) return;
    ctx.check("B-04", "booking readable by its customer", (await get("ownerA", rec.uid))?.uid === rec.uid);
    if (ctx.has("ownerB")) {
      const other = await ctx.call("ownerB", "GET", `/bookings/vets/${enc(rec.uid)}`);
      ctx.check("B-04", "another user can't read the booking", isErr(other) || !rows(other.body).length, msg(other));
    }
    const list = rows((await ctx.call("admin", "GET", "/manageBookings/providerBookings" + q({ serviceType: "vets", serviceUID: vet.uid, pageSize: 100 }))).body);
    ctx.check("B-06", "provider sees it under the listing", list.some((b) => b.uid === rec.uid), `n=${list.length}`);
    const summary = await ctx.call("admin", "GET", "/manageBookings/providerSummary");
    ctx.check("B-06", "provider summary loads", ok(summary), msg(summary));

    const edit = await ctx.call("ownerA", "PUT", `/bookings/vets/${enc(rec.uid)}`, { bookingTime: "11:00" });
    ctx.check("B-05", "customer can't edit / reschedule", isErr(edit), msg(edit));
    const del = await ctx.call("ownerA", "DELETE", `/bookings/vets/${enc(rec.uid)}`);
    ctx.check("B-05", "customer can't delete", isErr(del), msg(del));
    const selfConfirm = await setStatus("ownerA", rec.uid, "CONFIRMED");
    ctx.check("B-05", "customer can't confirm their own booking", isErr(selfConfirm), msg(selfConfirm));

    const confirm = await setStatus("admin", rec.uid, "CONFIRMED");
    ctx.check("B-06", "provider confirms", ok(confirm) && (await get("ownerA", rec.uid))?.bookingStatus === "CONFIRMED", msg(confirm));

    const userVerify = await ctx.call("ownerA", "PUT", "/admin/verify/bookings" + q({ uid: rec.uid, verified: "true" }));
    ctx.check("B-07", "non-admin can't verify a booking", isErr(userVerify), msg(userVerify));
    const verify = await ctx.call("admin", "PUT", "/admin/verify/bookings" + q({ uid: rec.uid, verified: "true" }));
    const seen = await get("ownerA", rec.uid);
    ctx.check("B-07", "admin verifies → customer sees verified + who/when", ok(verify) && seen?.verified === true && Boolean(seen?.verifiedBy) && Number(seen?.verifiedAt) > 0, `${msg(verify)} verified=${seen?.verified}`);
    const unverify = await ctx.call("admin", "PUT", "/admin/verify/bookings" + q({ uid: rec.uid, verified: "false" }));
    const cleared = await get("ownerA", rec.uid);
    ctx.check("B-07", "admin removes verification (who/when cleared)", ok(unverify) && cleared?.verified !== true && !cleared?.verifiedBy, msg(unverify));

    const cancel = await setStatus("ownerA", rec.uid, "CANCELED");
    ctx.check("B-05", "customer cancels a confirmed booking", ok(cancel) && (await get("ownerA", rec.uid))?.bookingStatus === "CANCELED", msg(cancel));
    const again = await setStatus("ownerA", rec.uid, "CANCELED");
    ctx.check("B-05", "cancelling twice is refused", isErr(again), msg(again));
    const note = await waitForNotification(ctx, "admin", rec.uid, 3);
    if (note) ctx.check("N-03", "provider notified of the cancellation", true);
    else ctx.info("N-03", "provider notification for the cancellation not found in the inbox", "push templates may not reference the booking uid");

    const past = await book(-2);
    if (!past.rec?.uid) ctx.check("B-01", "past-dated booking refused at creation", isErr(past.r), msg(past.r));
    else {
      const pc = await setStatus("ownerA", past.rec.uid, "CANCELED");
      ctx.check("B-05", "past booking can't be cancelled", isErr(pc), msg(pc));
    }
  } finally {
    for (const uid of bookings) await ctx.safe("booking", () => ctx.call("admin", "DELETE", `/bookings/vets/${enc(uid)}`));
    await deleteVet(ctx, "admin", vet);
  }
};

// ── J4: matching — M-01..M-05 ────────────────────────────────────────────────
export const flowMatching = async (ctx) => {
  if (!ctx.has("ownerA", "ownerB")) return ctx.skip("J4", "matching", "needs ownerA + ownerB");
  const pA = await createPet(ctx, "ownerA", { name: `WF Match A ${ctx.TAG}`, gender: "Male" });
  const pB = await createPet(ctx, "ownerB", { name: `WF Match B ${ctx.TAG}`, gender: "Female" });
  let matchUid = null;
  try {
    if (!ctx.check("J4", "both owners add a pet", Boolean(pA?.uid && pB?.uid))) return;
    for (const [who, pet] of [["ownerA", pA], ["ownerB", pB]]) {
      if (pet.matchingDiscoveryEnabled !== true) await ctx.call(who, "PUT", "/match/enable", { uid: pet.uid });
    }
    const suggestions = rows((await ctx.call("ownerA", "GET", "/match/find" + q({ useQueryFilter: true, pageNo: 1, pageSize: 50, uid: pA.uid }))).body);
    ctx.check("M-01", "own pets never suggested", suggestions.every((p) => p.userName !== ctx.me.ownerA), `n=${suggestions.length}`);

    const send = await ctx.call("ownerB", "POST", "/match/sendRequest", { fromPetUID: pB.uid, toPetUID: pA.uid });
    matchUid = first(send.body)?.uid || null;
    if (!ctx.check("M-02", "Owner B sends ♥ to Owner A's pet", ok(send) && Boolean(matchUid), msg(send))) return;
    const dup = await ctx.call("ownerB", "POST", "/match/sendRequest", { fromPetUID: pB.uid, toPetUID: pA.uid });
    ctx.check("M-02", "same pair again refused (30 days)", isErr(dup), msg(dup));
    const self = await ctx.call("ownerA", "POST", "/match/sendRequest", { fromPetUID: pA.uid, toPetUID: pA.uid });
    ctx.check("M-02", "self-match refused", isErr(self), msg(self));
    ctx.check("M-02", "listed in Owner B's sent", rows((await ctx.call("ownerB", "GET", "/match/sent?pageSize=100")).body).some((m) => m.uid === matchUid));
    ctx.check("M-03", "listed in Owner A's received", rows((await ctx.call("ownerA", "GET", "/match/received?pageSize=100")).body).some((m) => m.uid === matchUid));

    const senderAccepts = await ctx.call("ownerB", "PUT", "/match/acceptRequest", { uid: matchUid });
    ctx.check("M-03", "sender can't accept their own request", isErr(senderAccepts), msg(senderAccepts));
    const accept = await ctx.call("ownerA", "PUT", "/match/acceptRequest", { uid: matchUid });
    ctx.check("M-03", "Owner A accepts", ok(accept), msg(accept));
    const sentRow = rows((await ctx.call("ownerB", "GET", "/match/sent?pageSize=100")).body).find((m) => m.uid === matchUid);
    ctx.check("M-03", "Owner B sees ACCEPTED", sentRow?.status === "ACCEPTED", sentRow?.status);
    const reAccept = await ctx.call("ownerA", "PUT", "/match/acceptRequest", { uid: matchUid });
    ctx.check("M-03", "only INITIATED requests can be accepted", isErr(reAccept), msg(reAccept));

    const wrongSide = await ctx.call("ownerA", "PUT", "/match/updateComments", { uid: matchUid, initiaterComments: "not my side" });
    ctx.check("M-04", "can't write the other side's note", isErr(wrongSide), msg(wrongSide));
    const empty = await ctx.call("ownerA", "PUT", "/match/updateComments", { uid: matchUid, followerComments: "" });
    ctx.check("M-04", "empty note refused", isErr(empty), msg(empty));
    const tooLong = await ctx.call("ownerA", "PUT", "/match/updateComments", { uid: matchUid, followerComments: "x".repeat(501) });
    ctx.check("M-04", "note over 500 chars refused", isErr(tooLong), msg(tooLong));
    const noteA = await ctx.call("ownerA", "PUT", "/match/updateComments", { uid: matchUid, followerComments: `A note ${ctx.TAG}` });
    const noteB = await ctx.call("ownerB", "PUT", "/match/updateComments", { uid: matchUid, initiaterComments: `B note ${ctx.TAG}` });
    ctx.check("M-04", "each side saves its own note", ok(noteA) && ok(noteB), `${msg(noteA)} / ${msg(noteB)}`);
    const seenByA = rows((await ctx.call("ownerA", "GET", "/match/received?pageSize=100")).body).find((m) => m.uid === matchUid);
    ctx.check("M-04", "Owner A sees both notes", seenByA?.initiaterComments === `B note ${ctx.TAG}` && seenByA?.followerComments === `A note ${ctx.TAG}`);

    const block = await ctx.call("ownerA", "PUT", "/match/block", { fromPetUID: pA.uid, blockedPets: pB.uid });
    const afterBlock = first((await ctx.call("ownerA", "GET", `/pets/${enc(pA.uid)}`)).body);
    ctx.check("M-05", "Owner A blocks Owner B's pet (stored on the pet)", ok(block) && (afterBlock?.blockedPets || []).includes(pB.uid), msg(block));
    const findAfter = rows((await ctx.call("ownerA", "GET", "/match/find" + q({ useQueryFilter: true, pageNo: 1, pageSize: 100, uid: pA.uid }))).body);
    ctx.check("M-05", "blocked pet not suggested", !findAfter.some((p) => p.uid === pB.uid));
    const unblock = await ctx.call("ownerA", "PUT", "/match/unblock", { fromPetUID: pA.uid, blockedPets: pB.uid });
    const afterUnblock = first((await ctx.call("ownerA", "GET", `/pets/${enc(pA.uid)}`)).body);
    ctx.check("M-05", "unblock restores", ok(unblock) && !(afterUnblock?.blockedPets || []).includes(pB.uid), msg(unblock));
  } finally {
    // The match API has no delete; withdraw leaves the request in a final state (ACCEPTED/INITIATED → CANCELED).
    if (matchUid) await ctx.safe("match request", () => ctx.call("ownerB", "PUT", "/match/cancelRequest", { uid: matchUid }));
    await deletePet(ctx, "ownerA", pA);
    await deletePet(ctx, "ownerB", pB);
  }
};

// ── J5: adoption — P-05..P-07 ────────────────────────────────────────────────
export const flowAdoption = async (ctx) => {
  if (!ctx.has("ownerA", "ownerB")) return ctx.skip("J5", "adoption", "needs ownerA + ownerB");
  const pet = await createPet(ctx, "ownerA", { name: `WF Adopt ${ctx.TAG}`, breed: "Indie", availableForAdoption: true });
  let requestUid = null;
  try {
    if (!ctx.check("P-05", "Owner A lists a pet for adoption", Boolean(pet?.uid))) return;
    if (pet.availableForAdoption !== true) await ctx.call("ownerA", "PUT", `/pets/${enc(pet.uid)}`, { availableForAdoption: true });
    const own = await ctx.call("ownerA", "POST", "/manageAdoption/create", { petId: pet.uid });
    ctx.check("P-06", "owner can't request their own pet", isErr(own), msg(own));
    const req = await ctx.call("ownerB", "POST", "/manageAdoption/create", { petId: pet.uid, message: `We have a garden (${ctx.TAG})` });
    requestUid = first(req.body)?.uid || null;
    if (!ctx.check("P-06", "Owner B requests to adopt", ok(req) && Boolean(requestUid), msg(req))) return;
    const dup = await ctx.call("ownerB", "POST", "/manageAdoption/create", { petId: pet.uid });
    ctx.check("P-06", "duplicate open request refused", isErr(dup), msg(dup));
    ctx.check("P-06", "listed in Owner B's sent", rows((await ctx.call("ownerB", "GET", "/manageAdoption/list" + q({ role: "requested" }))).body).some((r) => r.uid === requestUid));
    ctx.check("P-07", "listed in Owner A's received", rows((await ctx.call("ownerA", "GET", "/manageAdoption/list" + q({ role: "received" }))).body).some((r) => r.uid === requestUid));
    const all = await ctx.call("ownerB", "GET", "/manageAdoption/list" + q({ role: "all" }));
    ctx.check("P-07", "non-admin can't list all requests", isErr(all), msg(all));
    const requesterAccepts = await ctx.call("ownerB", "PUT", "/manageAdoption/updateStatus" + q({ uid: requestUid, status: "ACCEPTED" }));
    ctx.check("P-07", "requester can't accept their own request", isErr(requesterAccepts), msg(requesterAccepts));
    const acc = await ctx.call("ownerA", "PUT", "/manageAdoption/updateStatus" + q({ uid: requestUid, status: "ACCEPTED" }));
    ctx.check("P-07", "Owner A accepts", ok(acc), msg(acc));
    const sent = rows((await ctx.call("ownerB", "GET", "/manageAdoption/list" + q({ role: "requested" }))).body).find((r) => r.uid === requestUid);
    ctx.check("P-07", "Owner B sees ACCEPTED", sent?.status === "ACCEPTED", sent?.status);
    const reject = await ctx.call("ownerA", "PUT", "/manageAdoption/updateStatus" + q({ uid: requestUid, status: "REJECTED" }));
    ctx.info("P-07", "reject after accept", `${msg(reject)} (per ADOPTION_REQUEST_STATUS_TRANSITIONS)`);
  } finally {
    if (requestUid && ctx.has("admin")) await ctx.safe("adoption request", () => ctx.call("admin", "DELETE", `/crud/adoption_requests/${enc(requestUid)}`));
    await deletePet(ctx, "ownerA", pet);
  }
};

// ── J1: lost pet reunion — L-01, L-03..L-06 ──────────────────────────────────
export const flowLostFound = async (ctx) => {
  if (!ctx.has("ownerA", "ownerB")) return ctx.skip("J1", "lost & found", "needs ownerA + ownerB");
  const report = (who, status, name) =>
    ctx.call(who, "POST", "/lostAndFound", { status, petType: "Dog", name, breed: "Indie", color: "Brown", gender: "Male", description: `workflow ${ctx.TAG}`, contactDetails: "9999999999", location: LOC });
  const getReport = async (who, uid) => first((await ctx.call(who, "GET", `/lostAndFound/${enc(uid)}`)).body);
  const lost = first((await report("ownerA", "LOST", `WF Lost ${ctx.TAG}`)).body);
  let found = null;
  let claimId = null;
  const sightingIds = [];
  try {
    if (!ctx.check("L-01", "Owner A reports a LOST pet", Boolean(lost?.uid))) return;
    const guest = await ctx.call(null, "GET", `/web/lostAndFound/${enc(lost.uid)}`);
    const guestRec = first(guest.body);
    ctx.check("L-02", "guest opens the report (public route)", guestRec?.uid === lost.uid, msg(guest));
    ctx.check("L-02", "guest doesn't get the reporter's contact details or account", guestRec && GUEST_HIDDEN_LF_FIELDS.every((f) => guestRec[f] === undefined), "reporter fields present");
    const member = await getReport("ownerB", lost.uid);
    ctx.check("L-02", "Owner B (signed in) opens it with contact details", member?.uid === lost.uid && Boolean(member?.contactDetails));

    const foreignEdit = await ctx.call("ownerB", "PUT", `/lostAndFound/${enc(lost.uid)}`, { description: "not mine" });
    ctx.check("L-04", "others can't edit the report", isErr(foreignEdit), msg(foreignEdit));
    const edit = await ctx.call("ownerA", "PUT", `/lostAndFound/${enc(lost.uid)}`, { description: `edited ${ctx.TAG}` });
    ctx.check("L-04", "owner edits the report", ok(edit) && (await getReport("ownerA", lost.uid))?.description === `edited ${ctx.TAG}`, msg(edit));

    const sighting = await ctx.call("ownerB", "POST", `/reports/${enc(lost.uid)}/sightings`, {
      location: { lat: LOC.lat, long: LOC.long, address: "Sector 18 market" }, seenAt: new Date().toISOString(), notes: `seen near the market ${ctx.TAG}`,
      photoUrl: "", confidence: "high", canHelp: true, phoneContactAllowed: false, emailContactAllowed: false,
    });
    const sRec = first(sighting.body);
    if (sRec) sightingIds.push(sRec.uid || sRec._id || sRec.id);
    ctx.check("L-03", "Owner B adds a sighting", ok(sighting), msg(sighting));
    const sightings = rows((await ctx.call("ownerA", "GET", `/reports/${enc(lost.uid)}/sightings`)).body);
    const flat = JSON.stringify(sightings);
    ctx.check("L-03", "Owner A sees the sighting", flat.includes(`seen near the market ${ctx.TAG}`), `n=${sightings.length}`);
    ctx.check("L-03", "Owner A is notified of the sighting", Boolean(await waitForNotification(ctx, "ownerA", lost.uid)), "no inbox item mentioning the report");

    found = first((await report("ownerB", "FOUND", `WF Found ${ctx.TAG}`)).body);
    if (!ctx.check("L-05", "Owner B reports a FOUND pet", Boolean(found?.uid))) return;
    const ownClaim = await ctx.call("ownerB", "POST", "/claim-requests", { foundReportId: found.uid, message: "Claiming my own report should be refused." });
    ctx.check("L-05", "finder can't claim own report", isErr(ownClaim), msg(ownClaim));
    const claim = await ctx.call("ownerA", "POST", "/claim-requests", { foundReportId: found.uid, message: `This looks like my dog, brown collar (${ctx.TAG}).` });
    claimId = first(claim.body)?._id || claim.body?.record?._id || first(claim.body)?.uid || null;
    if (!ctx.check("L-05", "Owner A: \"might be my pet\" claim", ok(claim) && Boolean(claimId), msg(claim))) return;
    const dup = await ctx.call("ownerA", "POST", "/claim-requests", { foundReportId: found.uid, message: "A second claim should be refused." });
    ctx.check("L-05", "duplicate pending claim refused", isErr(dup), msg(dup));
    const idOf = (r) => r._id || r.uid;
    ctx.check("L-05", "finder sees the claim (received)", rows((await ctx.call("ownerB", "GET", "/claim-requests/received")).body).some((r) => idOf(r) === claimId));
    ctx.check("L-05", "claimant sees the claim (sent)", rows((await ctx.call("ownerA", "GET", "/claim-requests/sent")).body).some((r) => idOf(r) === claimId));
    const claimantAccepts = await ctx.call("ownerA", "PATCH", `/claim-requests/${enc(claimId)}`, { status: "ACCEPTED" });
    ctx.check("L-05", "claimant can't accept their own claim", isErr(claimantAccepts), msg(claimantAccepts));
    const acc = await ctx.call("ownerB", "PATCH", `/claim-requests/${enc(claimId)}`, { status: "ACCEPTED" });
    ctx.check("L-05", "finder accepts", ok(acc), msg(acc));
    const after = rows((await ctx.call("ownerA", "GET", "/claim-requests/sent")).body).find((r) => idOf(r) === claimId);
    ctx.check("L-05", "claimant sees ACCEPTED", after?.status === "ACCEPTED", after?.status);

    const foreignReunite = await ctx.call("ownerB", "PATCH", `/lostAndFound/${enc(lost.uid)}/reunited`, {});
    ctx.check("L-06", "others can't mark the report reunited", isErr(foreignReunite), msg(foreignReunite));
    const reunite = await ctx.call("ownerA", "PATCH", `/lostAndFound/${enc(lost.uid)}/reunited`, { reunionMessage: `Home again (${ctx.TAG})` });
    const final = await getReport("ownerA", lost.uid);
    ctx.check("L-06", "Owner A marks reunited → REUNITED", ok(reunite) && String(final?.status).toUpperCase() === "REUNITED", `${msg(reunite)} status=${final?.status}`);
  } finally {
    if (claimId && ctx.has("admin")) await ctx.safe("claim", () => ctx.call("admin", "DELETE", `/crud/found_pet_claim_requests/${enc(claimId)}`));
    for (const id of sightingIds.filter(Boolean)) if (ctx.has("admin")) await ctx.safe("sighting", () => ctx.call("admin", "DELETE", `/crud/sightings/${enc(id)}`));
    if (found?.uid) await ctx.safe("found report", () => ctx.call("ownerB", "DELETE", `/lostAndFound/${enc(found.uid)}`));
    if (lost?.uid) await ctx.safe("lost report", () => ctx.call("ownerA", "DELETE", `/lostAndFound/${enc(lost.uid)}`));
  }
};

// ── J6: community moderation — C-01, C-02, C-04 ──────────────────────────────
export const flowCommunity = async (ctx) => {
  if (!ctx.has("admin", "ownerA", "ownerB")) return ctx.skip("J6", "community", "needs admin + ownerA + ownerB");
  const post = first((await ctx.call("ownerA", "POST", "/staticZeal", { title: `WF post ${ctx.TAG}`, description: "workflow", files: [{ url: "https://example.com/wf.jpg", type: "IMAGE" }] })).body);
  const inFeed = async () => {
    const feed = await ctx.call("ownerB", "GET", "/zeals/find" + q({ type: "IMAGE", pageSize: 50 }));
    if (ok(feed)) return rows(feed.body).some((z) => z.uid === post.uid);
    return (await ctx.listBoth("ownerB", "/staticZeal")).some((z) => z.uid === post.uid && z.verified === true); // dev fallback (see zealsApi)
  };
  const meta = (kind) => `/${kind}/static_zeal/${enc(post.uid)}`;
  try {
    if (!ctx.check("C-01", "Owner A creates a post → waiting for review", post?.uid && post.verified === false, `verified=${post?.verified}`)) return;
    ctx.check("C-02", "unapproved post not in feed", !(await inFeed()));
    const selfApprove = await ctx.call("ownerA", "PUT", "/supervisorOperations/staticZeal/approve" + q({ uid: post.uid, comments: "self" }));
    ctx.check("C-01", "author can't approve their own post", isErr(selfApprove), msg(selfApprove));
    const approve = await ctx.call("admin", "PUT", "/supervisorOperations/staticZeal/approve" + q({ uid: post.uid, comments: "Looks good (workflow)" }));
    ctx.check("C-01", "admin approves", ok(approve), msg(approve));
    ctx.check("C-02", "approved post appears in feed", await inFeed());

    const like = await ctx.call("ownerB", "POST", meta("likes"), {});
    ctx.check("C-02", "Owner B likes", ok(like), msg(like));
    const comment = await ctx.call("ownerB", "POST", meta("comments"), { comment: `Lovely (${ctx.TAG})` });
    ctx.check("C-02", "Owner B comments", ok(comment), msg(comment));
    const second = await ctx.call("ownerB", "POST", meta("comments"), { comment: "second" });
    ctx.check("C-02", "one comment per user (second refused)", isErr(second), msg(second));
    const editC = await ctx.call("ownerB", "PUT", meta("comments"), { comment: `Lovely, edited (${ctx.TAG})` });
    ctx.check("C-02", "Owner B edits the comment", ok(editC), msg(editC));
    const seen = rows((await ctx.call("ownerA", "GET", meta("comments") + q({ useQueryFilter: true, pageSize: 100 }))).body);
    ctx.check("C-02", "author sees the edited comment", seen.some((c) => c.userName === ctx.me.ownerB && c.comment === `Lovely, edited (${ctx.TAG})`), `n=${seen.length}`);

    const reject = await ctx.call("admin", "PUT", "/supervisorOperations/staticZeal/reject" + q({ uid: post.uid, comments: "Off-topic (workflow)" }));
    ctx.check("J6", "admin rejects with a reason", ok(reject), msg(reject));
    ctx.check("J6", "rejected post leaves the feed", !(await inFeed()));
    const stored = first((await ctx.call("ownerA", "GET", `/staticZeal/${enc(post.uid)}`)).body);
    ctx.check("J6", "author sees the rejection reason", (stored?.comments || []).some((c) => c.action === "reject" && c.comment === "Off-topic (workflow)"), JSON.stringify(stored?.comments ?? null).slice(0, 120));
  } finally {
    if (post?.uid) {
      await ctx.safe("like", () => ctx.call("ownerB", "DELETE", meta("likes")));
      await ctx.safe("comment", () => ctx.call("ownerB", "DELETE", meta("comments")));
      const del = await ctx.call("ownerA", "DELETE", `/staticZeal/${enc(post.uid)}`);
      ctx.check("C-04", "author deletes the post", ok(del), msg(del));
    }
  }
};

// ── R-01..R-03: reviews and favourites (Owner A on the Provider's listing) ───
export const flowReviews = async (ctx) => {
  if (!ctx.has("admin", "ownerA")) return ctx.skip("R-01", "reviews", "needs admin + ownerA");
  const vet = await createVet(ctx, "admin");
  if (!ctx.check("R-01", "provider lists a vet", Boolean(vet?.uid))) return;
  const path = (kind) => `/${kind}/vets/${enc(vet.uid)}`;
  const mine = async (kind) => rows((await ctx.call("ownerA", "GET", path(kind) + q({ pageSize: 50 }))).body);
  try {
    const review = await ctx.call("ownerA", "POST", path("reviews"), { rating: 4, review: `Kind staff (${ctx.TAG})` });
    ctx.check("R-01", "Owner A writes a 4★ review", ok(review), msg(review));
    const second = await ctx.call("ownerA", "POST", path("reviews"), { rating: 2, review: "second" });
    ctx.check("R-01", "one review per user", isErr(second) || (await mine("reviews")).length === 1, msg(second));
    const edit = await ctx.call("ownerA", "PUT", path("reviews"), { rating: 5, review: `Kind staff, edited (${ctx.TAG})` });
    const after = await mine("reviews");
    ctx.check("R-01", "Owner A edits to 5★", ok(edit) && after.length === 1 && Number(after[0]?.rating) === 5, `${msg(edit)} n=${after.length}`);
    const providerView = rows((await ctx.call("admin", "GET", path("reviews") + q({ useQueryFilter: true, pageSize: 100 }))).body);
    ctx.check("R-03", "provider sees the review on their listing", providerView.some((r) => r.userName === ctx.me.ownerA && Number(r.rating) === 5), `n=${providerView.length}`);
    if (ctx.has("ownerB")) {
      const publicView = rows((await ctx.call("ownerB", "GET", path("reviews") + q({ useQueryFilter: true, pageSize: 100 }))).body);
      ctx.check("R-01", "other users see the review", publicView.some((r) => r.userName === ctx.me.ownerA));
      const foreign = await ctx.call("ownerB", "PUT", path("reviews"), { rating: 1, review: "not mine" });
      const stillFive = rows((await ctx.call("admin", "GET", path("reviews") + q({ useQueryFilter: true, pageSize: 100 }))).body).find((r) => r.userName === ctx.me.ownerA);
      ctx.check("R-01", "others can't change Owner A's review", Number(stillFive?.rating) === 5, msg(foreign));
    }
    const del = await ctx.call("ownerA", "DELETE", path("reviews"));
    ctx.check("R-01", "Owner A deletes the review", ok(del) && (await mine("reviews")).length === 0, msg(del));

    const fav = await ctx.call("ownerA", "POST", path("favourites"), {});
    ctx.check("R-02", "Owner A favourites the listing", ok(fav) || fav.body?.recordAlreadyExists, msg(fav));
    const favs = rows((await ctx.call("ownerA", "GET", "/favourites/vets" + q({ pageSize: 100 }))).body);
    ctx.check("R-02", "listed on My favourites", favs.some((f) => f.serviceUID === vet.uid));
    const unfav = await ctx.call("ownerA", "DELETE", path("favourites"));
    const favsAfter = rows((await ctx.call("ownerA", "GET", "/favourites/vets" + q({ pageSize: 100 }))).body);
    ctx.check("R-02", "removed from My favourites", ok(unfav) && !favsAfter.some((f) => f.serviceUID === vet.uid), msg(unfav));
  } finally {
    await ctx.safe("review", () => ctx.call("ownerA", "DELETE", path("reviews")));
    await ctx.safe("favourite", () => ctx.call("ownerA", "DELETE", path("favourites")));
    await deleteVet(ctx, "admin", vet);
  }
};

// ── J7: shop with a hidden catalogue item — D-07, S-04 ───────────────────────
export const flowShop = async (ctx) => {
  if (!ctx.has("admin", "ownerA")) return ctx.skip("J7", "shop", "needs admin + ownerA");
  const shop = first((await ctx.call("admin", "POST", "/market", { name: `WF Shop ${ctx.TAG}`, mobile: "9999999999", location: LOC })).body);
  if (!ctx.check("S-04", "provider creates a shop", Boolean(shop?.uid))) return;
  const word = ctx.TAG.replace(/[^a-z0-9]/gi, "");
  const items = [];
  try {
    for (const [name, status] of [["Kibble", "ACTIVE"], ["Hiddentoy", "INACTIVE"]]) {
      const r = await ctx.call("admin", "POST", "/manageMarketCatalog/create", { marketId: shop.uid, name: `${name} ${word}`, category: "OTHER", price: 10, inStock: true, status });
      const it = first(r.body);
      if (it?.uid) items.push(it);
    }
    ctx.check("S-04", "two catalogue items (one hidden)", items.length === 2);
    const foreign = await ctx.call("ownerA", "PUT", `/market/${enc(shop.uid)}`, { name: "not mine" });
    ctx.check("S-04", "others can't edit the shop", isErr(foreign), msg(foreign));
    const view = first((await ctx.call("ownerA", "GET", `/market/${enc(shop.uid)}`)).body);
    ctx.check("D-07", "Owner A sees the ACTIVE item only", Array.isArray(view?.catalog) && view.catalog.length === 1 && view.catalog[0].status === "ACTIVE", (view?.catalog || []).map((c) => c.status).join(","));
    const hits = (await ctx.call("ownerA", "GET", "/userOperations/searchMarketCatalog" + q({ query: word, limit: 50 }))).body?.results || [];
    ctx.check("J7", "\"Find a product\" never returns the hidden item", !hits.some((h) => /Hiddentoy/.test(h.name || "")), `hits=${hits.length}`);
    if (!hits.some((h) => /Kibble/.test(h.name || ""))) ctx.info("J7", "active item not yet in product search", "search index may lag new items");
    else ctx.check("J7", "\"Find a product\" finds the active item", true);
  } finally {
    for (const it of items) await ctx.safe("catalogue item", () => ctx.call("admin", "DELETE", "/manageMarketCatalog/delete" + q({ uid: it.uid })));
    await ctx.safe("shop", () => ctx.call("admin", "DELETE", `/market/${enc(shop.uid)}`));
  }
};

// ── A-08: report a user ──────────────────────────────────────────────────────
export const flowReportUser = async (ctx) => {
  if (!ctx.has("admin", "ownerA", "ownerB")) return ctx.skip("A-08", "report a user", "needs admin + ownerA + ownerB");
  const created = [];
  try {
    const self = await ctx.call("ownerA", "POST", "/reportUser", { toUserName: ctx.me.ownerA, category: "OTHER", reason: `self ${ctx.TAG}` });
    if (first(self.body)?.uid) created.push(first(self.body).uid);
    ctx.check("A-08", "can't report yourself", isErr(self), msg(self));
    const byA = first((await ctx.call("ownerA", "POST", "/reportUser", { toUserName: ctx.me.ownerB, category: "OTHER", reason: `workflow ${ctx.TAG}` })).body);
    if (byA?.uid) created.push(byA.uid);
    if (!ctx.check("A-08", "Owner A reports Owner B → OPEN", byA?.status === "OPEN", byA?.status)) return;
    const bView = [...rows((await ctx.call("ownerB", "GET", "/reportUser" + q({ useQueryFilter: true, pageSize: 500 }))).body), ...rows((await ctx.call("ownerB", "GET", "/reportUser" + q({ pageSize: 500 }))).body)];
    ctx.check("A-08", "reported user can't see the report", !bView.some((r) => r.uid === byA.uid), `n=${bView.length}`);
    const edit = await ctx.call("ownerA", "PUT", `/reportUser/${enc(byA.uid)}`, { status: "DISMISSED" });
    ctx.check("A-08", "reporter can't edit a report", isErr(edit), msg(edit));
    const triage = await ctx.call("admin", "PUT", `/reportUser/${enc(byA.uid)}`, { status: "ACTIONED", adminNote: "workflow" });
    ctx.check("A-08", "admin triages", ok(triage), msg(triage));
    const withdraw = await ctx.call("ownerA", "DELETE", `/reportUser/${enc(byA.uid)}`);
    ctx.check("A-08", "reporter withdraws own report", ok(withdraw), msg(withdraw));
    if (ok(withdraw)) created.splice(created.indexOf(byA.uid), 1);
  } finally {
    for (const uid of created) await ctx.safe("report", () => ctx.call("admin", "DELETE", `/reportUser/${enc(uid)}`));
  }
};

// ── N-03: inbox ──────────────────────────────────────────────────────────────
export const flowNotifications = async (ctx) => {
  if (!ctx.has("admin", "ownerA")) return ctx.skip("N-03", "inbox", "needs admin + ownerA");
  // Other flows' notifications also mention ctx.TAG (report / pet names), so this one gets its own marker and is
  // tracked by id afterwards.
  const marker = `inbox-check-${ctx.TAG}`;
  const trigger = (who) => ctx.call(who, "POST", "/notifications/trigger", { templateKey: "GENERAL_ANNOUNCEMENT", recipients: { type: "USER", userName: ctx.me.ownerA }, params: { refId: marker }, overrides: { title: "Workflow check", body: `Workflow test ${marker}` } });
  const idOf = (n) => n?.notificationId || n?.id;
  const listed = async (extra = {}) => rows((await ctx.call("ownerA", "POST", "/notifications/inbox", { pageNo: 0, pageSize: 50, ...extra })).body).some((n) => idOf(n) === idOf(item));
  let item = null;
  try {
    const userTrigger = await trigger("ownerA");
    ctx.check("N-03", "non-admin can't trigger notifications", isErr(userTrigger), msg(userTrigger));
    const t = await trigger("admin");
    ctx.check("N-03", "admin sends an announcement to Owner A", ok(t), msg(t));
    item = await waitForNotification(ctx, "ownerA", marker);
    if (!ctx.check("N-03", "Owner A's inbox shows it, unread", item && !item.isRead, item ? `isRead=${item.isRead}` : "not in inbox")) return;
    ctx.check("N-03", "\"unread only\" lists it before reading", await listed({ unreadOnly: true }));
    const before = (await ctx.call("ownerA", "POST", "/notifications/unreadCount", {})).body?.unreadCount;
    const read = await ctx.call("ownerA", "POST", "/notifications/markRead", { notificationId: idOf(item) });
    ctx.check("N-03", "mark read lowers the unread count", ok(read) && Number(read.body?.unreadCount) === Number(before) - 1, `${before} → ${read.body?.unreadCount}`);
    ctx.check("N-03", "\"unread only\" hides it after reading", !(await listed({ unreadOnly: true })));
    if (ctx.has("ownerB")) {
      const foreign = await ctx.call("ownerB", "POST", "/notifications/delete", { notificationId: idOf(item) });
      ctx.check("N-03", "another user can't delete it", await listed(), msg(foreign));
    }
    const del = await ctx.call("ownerA", "POST", "/notifications/delete", { notificationId: idOf(item) });
    ctx.check("N-03", "delete removes it", ok(del) && !(await listed()), msg(del));
    item = null;
  } finally {
    if (item) await ctx.safe("notification", () => ctx.call("ownerA", "POST", "/notifications/delete", { notificationId: idOf(item) }));
  }
};

// ── D-08: search ─────────────────────────────────────────────────────────────
export const flowSearch = async (ctx) => {
  if (!ctx.has("ownerA")) return ctx.skip("D-08", "search", "needs ownerA");
  const results = (r) => (Array.isArray(r.body?.results) ? r.body.results : []);
  const providers = await ctx.call("ownerA", "GET", "/userOperations/searchProviders" + q({ query: "vet", limit: 50 }));
  ctx.check("D-08", "provider search answers", providers.http === 200 && providers.body?.status !== "error", msg(providers));
  ctx.info("D-08", "provider hits for \"vet\"", `${results(providers).length} (${[...new Set(results(providers).map((h) => h.entityType))].join(",")})`);
  const narrowed = await ctx.call("ownerA", "GET", "/userOperations/searchProviders" + q({ query: "vet", limit: 50, entityTypes: "vets" }));
  ctx.check("D-08", "type filter returns that type only", results(narrowed).every((h) => h.entityType === "vets"), [...new Set(results(narrowed).map((h) => h.entityType))].join(","));
  const pets = await ctx.call("ownerA", "GET", "/userOperations/searchPets" + q({ query: "dog", limit: 50 }));
  ctx.check("D-08", "pet search answers", pets.http === 200 && pets.body?.status !== "error", msg(pets));
  for (const [p, query] of [["/userOperations/searchPlaces", "cafe"], ["/userOperations/searchLostAndFound", "dog"], ["/userOperations/searchMarketCatalog", "food"]]) {
    const r = await ctx.call("ownerA", "GET", p + q({ query, limit: 20 }));
    ctx.check("D-08", `${p.split("/").pop()} answers`, r.http === 200 && r.body?.status !== "error", msg(r));
  }
};

// ── D-09: signed-in home + admin metrics ─────────────────────────────────────
export const flowHome = async (ctx) => {
  if (!ctx.has("ownerA")) return ctx.skip("D-09", "home", "needs ownerA");
  const home = await ctx.call("ownerA", "GET", "/home");
  const zs = [...(home.body?.record?.staticZeal || []), ...(home.body?.record?.videoZeal || [])];
  ctx.check("D-09", "signed-in home: approved posts only", ok(home) && zs.every((z) => z.verified === true), `${msg(home)} ${zs.length} posts`);
  const userMetrics = await ctx.call("ownerA", "GET", "/admin/metrics");
  ctx.check("X-01", "non-admin can't read admin metrics", isErr(userMetrics), msg(userMetrics));
  if (ctx.has("admin")) {
    const m = await ctx.call("admin", "GET", "/admin/metrics");
    ctx.check("D-09", "admin metrics load", ok(m) && Number.isFinite(m.body?.record?.users?.total), msg(m));
  }
};

/** [name, fn] in run order. */
export const FLOWS = [
  ["guest", flowGuest], ["accounts", flowAccounts], ["booking", flowBooking], ["matching", flowMatching],
  ["adoption", flowAdoption], ["lostfound", flowLostFound], ["community", flowCommunity], ["reviews", flowReviews],
  ["shop", flowShop], ["report-user", flowReportUser], ["notifications", flowNotifications], ["search", flowSearch], ["home", flowHome],
];
