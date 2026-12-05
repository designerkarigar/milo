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

// ── P-01…P-20: pet registration + insurance, owner side (/pet-insurance pages) ──
// Same calls as the web pages: documents go straight to the PRIVATE bucket under pet-docs/<own uid>/ (Firebase Storage
// REST with the member's Firebase token — the rules the web SDK is subject to), then their references go to /petServices.
// Cleanup: appointment cancelled, application withdrawn, the test certificate rejected by the admin (so it leaves the
// agents' queue), pet deleted. Uploaded files stay in the bucket (members may not delete; they are tiny).
const PRIVATE_DOCS_BUCKET = process.env.PRIVATE_DOCS_BUCKET || "milo-private-docs";
const TINY_PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 72 72]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");
const TINY_PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
const jwtClaims = (token) => JSON.parse(Buffer.from(String(token).split(".")[1], "base64url").toString());

/** Same layout as ownerJourneyRules.documentStoragePath. */
const docPath = (owner, process, petId, code, ext) =>
  `pet-docs/${owner}/${process.toLowerCase()}/${String(petId).toLowerCase().replace(/[^a-z0-9_-]+/g, "-")}/${code.toLowerCase()}-${Date.now()}-${Math.floor(Math.random() * 1e9)}.${ext}`;

const uploadPrivate = async (token, path, bytes, contentType) => {
  const r = await fetch(`https://firebasestorage.googleapis.com/v0/b/${PRIVATE_DOCS_BUCKET}/o?uploadType=media&name=${enc(path)}`, {
    method: "POST",
    headers: { Authorization: `Firebase ${token}`, "Content-Type": contentType },
    body: bytes,
  });
  return r.status;
};

/** Uploads one file per requirement (that the caller still needs) → document references. */
const uploadFor = async (ctx, owner, process, petId, requirements) => {
  const refs = [];
  for (const r of requirements) {
    const kind = (r.allowedMimeTypes || []).includes("application/pdf") ? ["application/pdf", "pdf", TINY_PDF] : (r.allowedMimeTypes || []).includes("image/png") ? ["image/png", "png", TINY_PNG] : null;
    if (!kind) {
      ctx.info("P-08", `no test file for ${r.documentTypeCode}`, (r.allowedMimeTypes || []).join(","));
      continue;
    }
    const path = docPath(owner, process, petId, r.documentTypeCode, kind[1]);
    const status = await uploadPrivate(ctx.tokens.ownerA, path, kind[2], kind[0]);
    ctx.check("P-08", `upload ${r.documentTypeCode} to own private folder`, status === 200, `HTTP ${status}`);
    const ref = { documentTypeCode: r.documentTypeCode, storagePath: path };
    if (r.maxAgeDays) ref.issuedAt = Date.now() - 86400e3;
    refs.push(ref);
  }
  return refs;
};

export const flowPetServices = async (ctx) => {
  if (!ctx.has("ownerA")) return ctx.skip("P-01", "pet services", "needs ownerA");
  const ps = (method, action, { query, body } = {}) => ctx.call("ownerA", method, `/petServices/${action}` + (query ? q(query) : ""), body);
  const journey = async (petId) => (await ps("GET", "getPetInsuranceJourney", { query: { petId } })).body?.record || null;

  const profile = first((await ctx.call("ownerA", "GET", "/loggedInUser")).body);
  const firebaseUid = jwtClaims(ctx.tokens.ownerA).user_id;
  const owner = profile?._idpUserName;
  ctx.check("P-01", "member's document folder id = Firebase uid (what storage rules allow)", owner && owner === firebaseUid, `${owner ? "differs" : "missing"}`);
  if (!owner) return;

  const pet = await createPet(ctx, "ownerA");
  if (!ctx.check("P-01", "test pet created", pet?.uid)) return;
  let appointmentId = null;
  let registrationId = null;
  let applicationId = null;
  try {
    const j0 = await journey(pet.uid);
    ctx.check("P-02", "new pet: not registered, book or upload offered", j0?.registration?.stage === "NOT_STARTED" && ["BOOK_REGISTRATION_APPOINTMENT", "UPLOAD_CERTIFICATE"].every((a) => j0.nextActions.includes(a)), JSON.stringify(j0?.nextActions));
    const other = await ctx.call(null, "GET", `/petServices/getPetInsuranceJourney${q({ petId: pet.uid })}`);
    ctx.check("X-01", "journey needs sign-in", isErr(other) || other.http === 401, msg(other));

    // ── appointment: book → visible in journey + list → cancel ──
    const types = rows((await ps("GET", "listAppointmentTypes")).body).filter((t) => t.completionAction === "EXPECT_REGISTRATION_CERTIFICATE");
    const type = types[0];
    const center = type ? rows((await ps("GET", "searchAppointmentCenters", { query: { appointmentType: type.code, limit: 5 } })).body)[0] : null;
    if (!type || !center) ctx.skip("P-03", "book appointment", `no registration ${type ? "center" : "appointment type"} on this API`);
    else {
      const reqs = (await ps("GET", "getAppointmentRequirements", { query: { centerId: center.uid, appointmentType: type.code } })).body?.record;
      const avail = (await ps("GET", "getAppointmentAvailability", { query: { centerId: center.uid, appointmentType: type.code, days: 14 } })).body?.record;
      const minAt = Date.now() + ((reqs?.cancelCutoffHours || 0) + 26) * 3600e3; // late enough to cancel afterwards
      const slot = (avail?.days || [])
        .flatMap((d) => d.slots.filter((s) => s.remaining > 0).map((s) => ({ date: d.date, slotStart: s.slotStart })))
        .find((s) => new Date(`${s.date}T${s.slotStart}:00+05:30`).getTime() > minAt);
      if (!slot) ctx.skip("P-03", "book appointment", "no open slot far enough ahead");
      else {
        const documents = reqs.documentsMode === "UPLOAD_BEFORE_BOOKING" ? await uploadFor(ctx, owner, "APPOINTMENT_BOOKING", pet.uid, (reqs.documents || []).filter((d) => d.required)) : undefined;
        const booked = await ps("POST", "bookAppointment", { body: { centerId: center.uid, appointmentType: type.code, petId: pet.uid, date: slot.date, slotStart: slot.slotStart, documents, notes: ctx.TAG } });
        appointmentId = booked.body?.record?.uid || null;
        ctx.check("P-03", "book a registration appointment", ok(booked) && appointmentId, msg(booked));
        const j1 = await journey(pet.uid);
        ctx.check("P-04", "journey shows the appointment", ["APPOINTMENT_REQUESTED", "APPOINTMENT_CONFIRMED"].includes(j1?.registration?.stage) && j1.registration.appointmentId === appointmentId, j1?.registration?.stage);
        const listed = rows((await ps("GET", "listAppointments", { query: { petId: pet.uid } })).body);
        ctx.check("P-05", "pet's appointments list it (card on the page)", listed.some((a) => a.uid === appointmentId && a.centerName && a.appointmentAt), `${listed.length} listed`);
        const cancelled = await ps("PUT", "updateAppointmentStatus", { body: { uid: appointmentId, status: "CANCELED" } });
        ctx.check("P-06", "member cancels before the cutoff", ok(cancelled), msg(cancelled));
        if (ok(cancelled)) appointmentId = null;
        const j2 = await journey(pet.uid);
        ctx.check("P-07", "after cancelling, booking is offered again", j2?.nextActions?.includes("BOOK_REGISTRATION_APPOINTMENT"), JSON.stringify(j2?.nextActions));
      }
    }

    // ── certificate (self-obtained) ──
    const certReqs = rows((await ps("GET", "listDocumentRequirements", { query: { process: "REGISTRATION_CERTIFICATE" } })).body);
    const certDocs = await uploadFor(ctx, owner, "REGISTRATION_CERTIFICATE", pet.uid, certReqs.filter((r) => r.required));
    const foreign = await uploadPrivate(ctx.tokens.ownerA, docPath("someone-else-uid", "registration_certificate", pet.uid, "x", "pdf"), TINY_PDF, "application/pdf");
    ctx.check("P-09", "storage refuses another member's folder", foreign === 403 || foreign === 401, `HTTP ${foreign}`);
    const regNo = `WF-${Date.now().toString().slice(-8)}`;
    const issueDate = new Date(Date.now() - 30 * 86400e3).toISOString().slice(0, 10);
    const bad = await ps("POST", "submitPetRegistration", { body: { petId: pet.uid, source: "SELF_OBTAINED", corporationName: "WF Test Corporation", registrationNumber: "#", issueDate, documents: certDocs } });
    ctx.check("P-10", "invalid registration number refused", isErr(bad), msg(bad));
    const reg = await ps("POST", "submitPetRegistration", { body: { petId: pet.uid, source: "SELF_OBTAINED", corporationName: "WF Test Corporation", registrationNumber: regNo, issueDate, documents: certDocs } });
    registrationId = reg.body?.record?.uid || null;
    ctx.check("P-10", "submit self-obtained certificate", ok(reg) && reg.body.record.status === "PENDING_VERIFICATION", msg(reg));
    const j3 = await journey(pet.uid);
    ctx.check("P-11", "certificate under verification, insurance can start", j3?.registration?.stage === "CERTIFICATE_UNDER_VERIFICATION" && j3.nextActions.includes("START_INSURANCE_APPLICATION"), JSON.stringify(j3?.nextActions));
    if (certDocs[0]) {
      const link = await ps("GET", "getDocumentUrl", { query: { path: certDocs[0].storagePath } });
      const file = link.body?.record?.url ? Buffer.from(await (await fetch(link.body.record.url)).arrayBuffer()) : null;
      ctx.check("P-12", "member opens own document via signed link (same bytes)", file && (file.equals(TINY_PDF) || file.equals(TINY_PNG)), msg(link));
    }

    // ── insurance: draft → documents → consent → submit → withdraw ──
    const draft = await ps("POST", "createInsuranceDraft", { body: { petId: pet.uid } });
    applicationId = draft.body?.record?.uid || null;
    ctx.check("P-13", "start insurance application", ok(draft) && draft.body.record.status === "DRAFT", msg(draft));
    if (applicationId) {
      const insReqs = rows((await ps("GET", "listDocumentRequirements", { query: { process: "INSURANCE_APPLICATION" } })).body);
      const attached = new Set((draft.body.record.documents || []).map((d) => d.documentTypeCode)); // registration docs come along
      const insDocs = await uploadFor(ctx, owner, "INSURANCE_APPLICATION", pet.uid, insReqs.filter((r) => r.required && !attached.has(r.documentTypeCode)));
      const updated = await ps("PUT", "updateInsuranceDraft", { body: { uid: applicationId, documents: insDocs, planPreferences: { coverageType: "Accident & illness", sumInsured: 50000 } } });
      ctx.check("P-14", "documents complete → ready to submit", ok(updated) && updated.body.readyToSubmit === true, `${msg(updated)} ready=${updated.body?.readyToSubmit}`);
      const app = await ps("GET", "getInsuranceApplication", { query: { uid: applicationId } });
      const version = app.body?.consentVersion;
      ctx.check("P-15", "consent version supplied for the consent screen", Boolean(version), msg(app));
      const noConsent = await ps("PUT", "submitInsuranceApplication", { body: { uid: applicationId } });
      ctx.check("P-15", "submit without consent refused", isErr(noConsent), msg(noConsent));
      const submitted = await ps("PUT", "submitInsuranceApplication", { body: { uid: applicationId, consent: { accepted: true, version } } });
      ctx.check("P-16", "submit with consent", ok(submitted) && submitted.body.record.status === "SUBMITTED", msg(submitted));
      const j4 = await journey(pet.uid);
      ctx.check("P-17", "journey: application submitted, waiting for review", j4?.insurance?.stage === "SUBMITTED" && j4.nextActions.includes("WAIT_FOR_REVIEW"), `${j4?.insurance?.stage} ${JSON.stringify(j4?.nextActions)}`);
      const withdrawn = await ps("PUT", "withdrawInsuranceApplication", { body: { uid: applicationId, reason: "workflow test" } });
      ctx.check("P-18", "member withdraws", ok(withdrawn) && withdrawn.body.record.status === "WITHDRAWN", msg(withdrawn));
      if (ok(withdrawn)) applicationId = null;
      const j5 = await journey(pet.uid);
      ctx.check("P-19", "after withdrawing, a new application can start", j5?.nextActions?.includes("START_INSURANCE_APPLICATION"), JSON.stringify(j5?.nextActions));
      const staffOnly = await ps("PUT", "reviewPetRegistration", { body: { uid: registrationId, status: "VERIFIED" } });
      ctx.check("X-01", "member can't verify their own certificate", isErr(staffOnly), msg(staffOnly));
    }
  } finally {
    if (appointmentId) await ctx.safe("appointment", () => ps("PUT", "updateAppointmentStatus", { body: { uid: appointmentId, status: "CANCELED" } }));
    if (applicationId) await ctx.safe("application", () => ps("PUT", "withdrawInsuranceApplication", { body: { uid: applicationId } }));
    if (registrationId && ctx.tokens.admin) {
      await ctx.safe("certificate (reject so it leaves the agents' queue)", () =>
        ctx.call("admin", "PUT", "/petServices/reviewPetRegistration", { uid: registrationId, status: "REJECTED", reason: "Automated workflow test record, please ignore." })
      );
    }
    await deletePet(ctx, "ownerA", pet);
  }
};

/** [name, fn] in run order. */
// ── Master Controls row actions (dashboard lists: Verify / Unverify / Delete — adminRecordActions.js) ─────────────
const flowMasterControls = async (ctx) => {
  const getVet = async (uid) => first((await ctx.call("admin", "GET", `/vets/${enc(uid)}`)).body);
  let vet = null;
  let removed = false;
  try {
    vet = await createVet(ctx, "ownerA");
    if (!ctx.check("M-01", "Owner A lists a vet (starts unverified)", Boolean(vet?.uid) && vet.verified !== true, JSON.stringify(vet || {}).slice(0, 120))) return;

    const notAdmin = await ctx.call("ownerB", "PUT", "/admin/verify/vets" + q({ uid: vet.uid, verified: "true" }));
    ctx.check("M-02", "a member can't verify a listing", isErr(notAdmin), msg(notAdmin));
    const verify = await ctx.call("admin", "PUT", "/admin/verify/vets" + q({ uid: vet.uid, verified: "true" }));
    ctx.check("M-03", "admin verifies the vet", ok(verify) && (await getVet(vet.uid))?.verified === true, msg(verify));
    const unverify = await ctx.call("admin", "PUT", "/admin/verify/vets" + q({ uid: vet.uid, verified: "false", reason: `workflow ${ctx.TAG}` }));
    ctx.check("M-03", "admin unverifies it with a reason", ok(unverify) && (await getVet(vet.uid))?.verified === false, msg(unverify));

    const otherDelete = await ctx.call("ownerB", "DELETE", `/vets/${enc(vet.uid)}`);
    ctx.check("M-04", "another member can't delete the listing", isErr(otherDelete) && Boolean(await getVet(vet.uid)), msg(otherDelete));
    const del = await ctx.call("admin", "DELETE", `/vets/${enc(vet.uid)}`);
    removed = ok(del);
    ctx.check("M-05", "admin deletes it (soft): it no longer reads back", removed && !(await getVet(vet.uid)), msg(del));
    const again = await ctx.call("admin", "DELETE", `/vets/${enc(vet.uid)}`);
    ctx.check("M-05", "a second delete is refused (already removed)", isErr(again), msg(again));
  } finally {
    if (!removed) await deleteVet(ctx, "ownerA", vet);
  }

  // Every endpoint the buttons call exists on this gateway and answers as admin (a made-up uid → "not found", never NO ROUTE / 401).
  const ghost = `wf-missing-${ctx.TAG}`;
  const endpoints = [
    ["PUT", "/admin/verify/creches"], ["PUT", "/admin/verify/services"], ["PUT", "/admin/verify/ngo"],
    ["PUT", "/admin/verify/activists"], ["PUT", "/admin/verify/market"],
    ["DELETE", `/creches/${ghost}`], ["DELETE", `/services/${ghost}`], ["DELETE", `/ngo/${ghost}`],
    ["DELETE", `/crud/activists/${ghost}`], ["DELETE", `/crud/market/${ghost}`], ["DELETE", "/managePlaces/delete"],
  ];
  for (const [method, path] of endpoints) {
    const url = path + (path.startsWith("/admin/verify") ? q({ uid: ghost, verified: "true" }) : path.startsWith("/managePlaces") ? q({ uid: ghost }) : "");
    const r = await ctx.call("admin", method, url);
    ctx.check("M-06", `route answers: ${method} ${path.replace(ghost, "{uid}")}`, !r.noRoute && r.http !== 401 && r.http !== 403 && r.http < 500, msg(r));
  }
};

// ── Trust & Safety → Oversight: Sightings (Delete) and Adoption listings (Take down) — oversightApi.js ─────────────
const flowOversight = async (ctx) => {
  if (!ctx.has("ownerA", "ownerB", "admin")) return ctx.skip("O", "oversight", "needs ownerA + ownerB + admin");
  const lost = first((await ctx.call("ownerA", "POST", "/lostAndFound", {
    status: "LOST", petType: "Dog", name: `WF Oversight ${ctx.TAG}`, breed: "Indie", color: "Brown", gender: "Male", description: `workflow ${ctx.TAG}`, contactDetails: "9999999999", location: LOC,
  })).body);
  let sightingId = null;
  let sightingGone = false;
  const pet = await createPet(ctx, "ownerA", { name: `WF Listing ${ctx.TAG}`, breed: "Indie", availableForAdoption: true });
  try {
    if (ctx.check("O-01", "Owner A reports a LOST pet", Boolean(lost?.uid))) {
      const s = await ctx.call("ownerB", "POST", `/reports/${enc(lost.uid)}/sightings`, {
        location: { lat: LOC.lat, long: LOC.long, address: "Sector 18 market" }, seenAt: new Date().toISOString(), notes: `oversight sighting ${ctx.TAG}`,
        photoUrl: "", confidence: "low", canHelp: false, phoneContactAllowed: false, emailContactAllowed: false,
      });
      const rec = first(s.body);
      sightingId = rec?.uid || rec?._id || null;
      if (ctx.check("O-01", "Owner B adds a sighting", ok(s) && Boolean(sightingId), msg(s))) {
        const all = await ctx.call("admin", "GET", "/crud/sightings" + q({ useQueryFilter: true, reportId: lost.uid }));
        ctx.check("O-02", "admin lists sightings through /crud/sightings", rows(all.body).some((r) => r.uid === sightingId), msg(all));
        const member = await ctx.call("ownerA", "DELETE", `/crud/sightings/${enc(sightingId)}`);
        ctx.check("O-03", "the report owner can't delete someone else's sighting", isErr(member), msg(member));
        const del = await ctx.call("admin", "DELETE", `/crud/sightings/${enc(sightingId)}`);
        const left = rows((await ctx.call("ownerA", "GET", `/reports/${enc(lost.uid)}/sightings`)).body);
        sightingGone = ok(del) && !JSON.stringify(left).includes(`oversight sighting ${ctx.TAG}`);
        ctx.check("O-03", "admin deletes the sighting; the report no longer shows it", sightingGone, msg(del));
      }
    }

    if (ctx.check("O-04", "Owner A lists a pet for adoption", Boolean(pet?.uid))) {
      if (pet.availableForAdoption !== true) await ctx.call("ownerA", "PUT", `/pets/${enc(pet.uid)}`, { availableForAdoption: true });
      const adoptable = async () => rows((await ctx.call("admin", "GET", "/pets" + q({ useQueryFilter: true, availableForAdoption: true, pageSize: 200 }))).body).some((p) => p.uid === pet.uid);
      ctx.check("O-04", "admin sees it in Adoption listings", await adoptable());
      const other = await ctx.call("ownerB", "PUT", `/pets/${enc(pet.uid)}`, { availableForAdoption: false });
      ctx.check("O-05", "another member can't take the listing down", isErr(other) && (await adoptable()), msg(other));
      const down = await ctx.call("admin", "PUT", `/pets/${enc(pet.uid)}`, { availableForAdoption: false });
      ctx.check("O-05", "admin takes it down: off the list, pet kept", ok(down) && !(await adoptable()) && Boolean(first((await ctx.call("ownerA", "GET", `/pets/${enc(pet.uid)}`)).body)?.uid), msg(down));
    }
  } finally {
    if (sightingId && !sightingGone) await ctx.safe("sighting", () => ctx.call("admin", "DELETE", `/crud/sightings/${enc(sightingId)}`));
    if (lost?.uid) await ctx.safe("lost report", () => ctx.call("ownerA", "DELETE", `/lostAndFound/${enc(lost.uid)}`));
    await deletePet(ctx, "ownerA", pet);
  }
};

// ── Activity log & suspension (B2 / B6 / B7) — AU-01..AU-07, SU-01..SU-03 ───────────────────────────────────────────
// Sign-in capture, the admin read API, support-view lookups, admin-action audit (review removal), and member suspension.
// Runs LAST: suspending Owner B revokes their refresh tokens, so nothing may need Owner B afterwards.
const flowAudit = async (ctx) => {
  if (!ctx.has("admin", "ownerA", "ownerB")) return ctx.skip("AU-01", "audit", "needs admin + ownerA + ownerB");
  const activity = async (params) => ctx.call("admin", "GET", "/admin/activity" + q({ limit: 50, from: String(Date.now() - 3600e3), ...params }));
  const since = Date.now() - 5000;

  const denied = await ctx.call("ownerA", "GET", "/admin/activity");
  ctx.check("AU-01", "members can't read the activity log", isErr(denied) && !denied.noRoute, msg(denied));
  const bad = await ctx.call("admin", "GET", "/admin/activity" + q({ adminOnly: "yes" }));
  ctx.check("AU-01", "admin read API answers and validates (B7 build live)", /adminOnly must be true or false/.test(bad.body?.message || ""), msg(bad));

  // The runner signed Owner A in moments ago, so their first request recorded a LOGIN.
  const signIns = rows((await activity({ action: "LOGIN", userName: ctx.me.ownerA })).body);
  const latest = signIns[0];
  ctx.check("AU-02", "Owner A's sign-in is recorded (provider, platform, loginAt)", latest && latest.loginProvider === "password" && Number(latest.loginAt) > Date.now() - 3600e3, JSON.stringify(latest || null).slice(0, 200));
  const user = first((await ctx.call("admin", "GET", "/user" + q({ useQueryFilter: true, userName: ctx.me.ownerA }))).body);
  ctx.check("AU-02", "the user record carries lastLoginAt", Number(user?.lastLoginAt) > 0 && Number(user?.lastLoginAt) === Number(latest?.loginAt), `lastLoginAt=${user?.lastLoginAt} loginAt=${latest?.loginAt}`);
  await ctx.call("ownerA", "GET", "/loggedInUser");
  const again = rows((await activity({ action: "LOGIN", userName: ctx.me.ownerA })).body).filter((r) => Number(r.loginAt) === Number(latest?.loginAt));
  ctx.check("AU-02", "more requests on the same sign-in add no entries", again.length === 1, `n=${again.length}`);

  await ctx.call("admin", "GET", "/loggedInUser", undefined, { "enable-sandbox-mode": "true", "sandbox-username": ctx.me.ownerA });
  const lookups = rows((await activity({ userName: ctx.me.ownerA })).body).filter((r) => r.sandBoxModeOn && Number(r.time) >= since);
  ctx.check("AU-03", "a support-view lookup is logged with the admin as orgUser", lookups.some((r) => r.orgUser === ctx.me.admin), `n=${lookups.length}`);

  // B7: an admin removing a member's review is stored as an admin action, filed under the listing.
  const vet = await createVet(ctx, "admin");
  const path = `/reviews/vets/${enc(vet?.uid)}`;
  try {
    if (ctx.check("AU-04", "provider lists a vet", Boolean(vet?.uid))) {
      const review = await ctx.call("ownerA", "POST", path, { rating: 4, review: `audit ${ctx.TAG}` });
      ctx.check("AU-04", "Owner A reviews it", ok(review), msg(review));
      const removed = await ctx.call("admin", "DELETE", path + q({ userName: ctx.me.ownerA }));
      ctx.check("AU-04", "admin removes Owner A's review", ok(removed), msg(removed));
      const onListing = rows((await activity({ entity: "vets", entityReference: vet.uid })).body);
      const entry = onListing.find((r) => r.subEntity === "reviews");
      ctx.check("AU-05", "the removal is in the listing's activity: admin, Admin action, whose review",
        entry && entry.userName === ctx.me.admin && entry.adminAction === true && entry.subEntityReference1 === ctx.me.ownerA && /^Removed .+'s review$/.test(entry.description || ""),
        JSON.stringify(entry || onListing.map((r) => r.action)).slice(0, 220));
      const adminOnly = rows((await activity({ adminOnly: "true" })).body);
      ctx.check("AU-06", "adminOnly=true lists only admin actions", adminOnly.length > 0 && adminOnly.every((r) => r.adminAction === true), `n=${adminOnly.length}`);
      const memberMarked = rows((await activity({ adminOnly: "true", userName: ctx.me.ownerA })).body);
      ctx.check("AU-06", "Owner A's own review is not an admin action", memberMarked.length === 0, `n=${memberMarked.length}`);
      const leaked = onListing.concat(adminOnly).filter((r) => r.object !== undefined || r.location !== undefined);
      ctx.check("AU-07", "no request payloads or locations are returned", leaked.length === 0, `${leaked.length} rows`);
    }
  } finally {
    await ctx.safe("review", () => ctx.call("ownerA", "DELETE", path));
    await deleteVet(ctx, "admin", vet);
  }

  // B2: suspend Owner B, see the refusal, lift it. The finally always lifts.
  const suspend = (value, reason) => ctx.call("admin", "PUT", "/admin/suspendUser" + q({ userName: ctx.me.ownerB, suspended: String(value), ...(reason ? { reason } : {}) }));
  try {
    const s = await suspend(true, `workflow ${ctx.TAG}`);
    if (ctx.check("SU-01", "admin suspends Owner B", ok(s), msg(s))) {
      const refused = await ctx.call("ownerB", "GET", "/pets" + q({ pageSize: 1 }));
      ctx.check("SU-02", "Owner B's next request is refused with the reason", refused.http === 401 || (refused.body?.accountSuspended === true && refused.body?.reason === `workflow ${ctx.TAG}`), msg(refused));
      ctx.info("SU-02", "refused by", refused.http === 401 ? "the gateway (token rejected: account disabled / revoked)" : "the API (accountSuspended response)");
      const record = rows((await activity({ entity: "user", entityReference: ctx.me.ownerB })).body);
      ctx.check("SU-02", "the suspension is on Owner B's account activity", record.some((r) => r.action === "suspendUser" && r.adminAction === true), record.map((r) => r.action).join(","));
    }
  } finally {
    const lift = await suspend(false);
    ctx.check("SU-03", "admin lifts the suspension", ok(lift), msg(lift));
    const after = first((await ctx.call("admin", "GET", "/user" + q({ useQueryFilter: true, userName: ctx.me.ownerB }))).body);
    ctx.check("SU-03", "Owner B's record is no longer suspended", after && after.suspended !== true, `suspended=${after?.suspended}`);
  }
};

// ── Deploy runbook R20–R29 (milo-base/docs/runbooks/platform-deploy-runbook.md), API side ────────────────────────────
// Each check is what the dashboard button calls and what the runbook expects to change. Visual details (toasts, banners,
// badges) are covered by the web unit tests and the manual pass. R23 is the booking flow (B-06 / B-07).
// Suspends and re-enables Owner B, so it runs after `audit`, last.
const flowRunbook = async (ctx) => {
  if (!ctx.has("admin", "ownerA", "ownerB")) return ctx.skip("R20", "runbook", "needs admin + ownerA + ownerB");
  const activity = async (params) => rows((await ctx.call("admin", "GET", "/admin/activity" + q({ limit: 50, from: String(Date.now() - 3600e3), ...params }))).body);
  const UA_WEB = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";

  // R20 — take down an adoption listing with an accepted and a pending request.
  const pet = await createPet(ctx, "ownerA", { name: `WF Takedown ${ctx.TAG}`, breed: "Indie", availableForAdoption: true });
  const requestIds = [];
  try {
    if (ctx.check("R20", "Owner A lists a pet for adoption", Boolean(pet?.uid))) {
      if (pet.availableForAdoption !== true) await ctx.call("ownerA", "PUT", `/pets/${enc(pet.uid)}`, { availableForAdoption: true });
      const byAdmin = first((await ctx.call("admin", "POST", "/manageAdoption/create", { petId: pet.uid, message: `accepted one ${ctx.TAG}` })).body);
      const byB = first((await ctx.call("ownerB", "POST", "/manageAdoption/create", { petId: pet.uid, message: `pending one ${ctx.TAG}` })).body);
      [byAdmin, byB].forEach((r) => r?.uid && requestIds.push(r.uid));
      const acc = byAdmin?.uid ? await ctx.call("ownerA", "PUT", "/manageAdoption/updateStatus" + q({ uid: byAdmin.uid, status: "ACCEPTED" })) : null;
      if (ctx.check("R20", "one ACCEPTED and one PENDING request", acc && ok(acc) && Boolean(byB?.uid), acc ? msg(acc) : "requests not created")) {
        const down = await ctx.call("admin", "PUT", "/manageAdoption/takeDownListing" + q({ petId: pet.uid, reason: `test ${ctx.TAG}` }));
        // Toast "2 open requests closed; the owner was notified" comes from record.closedRequests (oversightApi.js).
        const closed = Number(first(down.body)?.closedRequests);
        ctx.check("R20", "take down closes both open requests (toast: 2 open requests closed)", ok(down) && closed === 2, `${msg(down)} closedRequests=${closed}`);
        const listed = rows((await ctx.call("admin", "GET", "/pets" + q({ useQueryFilter: true, availableForAdoption: true, pageSize: 200 }))).body).some((p) => p.uid === pet.uid);
        const stored = first((await ctx.call("ownerA", "GET", `/pets/${enc(pet.uid)}`)).body);
        ctx.check("R20", "pet off the adoption list, profile kept, adoptionTakeDown stamped", !listed && Boolean(stored?.uid) && Boolean(stored?.adoptionTakeDown), `listed=${listed} takeDown=${JSON.stringify(stored?.adoptionTakeDown ?? null).slice(0, 80)}`);
        const received = rows((await ctx.call("ownerA", "GET", "/manageAdoption/list" + q({ role: "received" }))).body);
        const status = (uid) => received.find((r) => r.uid === uid)?.status;
        ctx.check("R20", "accepted → WITHDRAWN, pending → REJECTED", status(byAdmin.uid) === "WITHDRAWN" && status(byB.uid) === "REJECTED", `${status(byAdmin.uid)} / ${status(byB.uid)}`);
        ctx.check("R20", "owner gets adoption_listing_removed quoting the reason", Boolean(await waitForNotification(ctx, "ownerA", `test ${ctx.TAG}`)));
        const adopterNote = await waitForNotification(ctx, "ownerB", "adoption_request_updated");
        ctx.check("R20", "adopter gets adoption_request_updated", Boolean(adopterNote));
      }
    }
  } finally {
    for (const uid of requestIds) await ctx.safe("adoption request", () => ctx.call("admin", "DELETE", `/crud/adoption_requests/${enc(uid)}`));
    await deletePet(ctx, "ownerA", pet);
  }

  // R21 + R29 (comment part) — remove a member's comment on a community post.
  const post = first((await ctx.call("ownerA", "POST", "/staticZeal", { title: `WF runbook post ${ctx.TAG}`, description: "runbook", files: [{ url: "https://example.com/wf.jpg", type: "IMAGE" }] })).body);
  const meta = (kind) => `/${kind}/static_zeal/${enc(post?.uid)}`;
  try {
    if (ctx.check("R21", "Owner A posts; admin approves", Boolean(post?.uid) && ok(await ctx.call("admin", "PUT", "/supervisorOperations/staticZeal/approve" + q({ uid: post.uid, comments: "ok" }))))) {
      const c = await ctx.call("ownerB", "POST", meta("comments"), { comment: `runbook comment ${ctx.TAG}` });
      ctx.check("R21", "Owner B comments", ok(c), msg(c));
      const count = async () => rows((await ctx.call("admin", "GET", meta("comments") + q({ useQueryFilter: true, pageSize: 100 }))).body).length;
      const before = await count();
      const member = await ctx.call("ownerA", "DELETE", meta("comments") + q({ userName: ctx.me.ownerB }));
      ctx.check("R21", "a member naming someone else's comment is refused", isErr(member) && (await count()) === before, msg(member));
      const removed = await ctx.call("admin", "DELETE", meta("comments") + q({ userName: ctx.me.ownerB }));
      ctx.check("R21", "admin removes it; the count drops", ok(removed) && (await count()) === before - 1, msg(removed));
      const entry = (await activity({ entity: "static_zeal", entityReference: post.uid })).find((r) => r.subEntity === "comments");
      ctx.check("R29", "\"Removed <member>'s comment\" under the post, admin action, by the admin",
        entry?.adminAction === true && entry.userName === ctx.me.admin && entry.description === `Removed ${ctx.me.ownerB}'s comment`, JSON.stringify(entry || null).slice(0, 200));
    }
  } finally {
    if (post?.uid) {
      await ctx.safe("comment", () => ctx.call("ownerB", "DELETE", meta("comments")));
      await ctx.safe("post", () => ctx.call("ownerA", "DELETE", `/staticZeal/${enc(post.uid)}`));
    }
  }

  // R22 — delete a pet shop: removed, hidden, no catalogue writes.
  const shop = first((await ctx.call("admin", "POST", "/market", { name: `WF Runbook Shop ${ctx.TAG}`, mobile: "9999999999", location: LOC })).body);
  if (ctx.check("R22", "test shop created", Boolean(shop?.uid))) {
    const del = await ctx.call("admin", "DELETE", `/crud/market/${enc(shop.uid)}`);
    ctx.check("R22", "admin deletes the shop", ok(del), msg(del));
    const seen = first((await ctx.call("ownerA", "GET", `/market/${enc(shop.uid)}`)).body);
    const listed = (await ctx.listBoth("ownerA", "/market")).some((m) => m.uid === shop.uid);
    ctx.check("R22", "hidden from members (detail + lists)", !seen && !listed, `detail=${Boolean(seen)} listed=${listed}`);
    const create = await ctx.call("admin", "POST", "/manageMarketCatalog/create", { marketId: shop.uid, name: `Item ${ctx.TAG}`, category: "OTHER", price: 1, inStock: true, status: "ACTIVE" });
    ctx.check("R22", "catalogue create answers \"This shop has been removed.\"", /This shop has been removed/.test(create.body?.message || ""), msg(create));
  }

  // R23 — booking confirm / verify from the row: the booking flow (B-06 provider confirms, B-07 admin verifies).
  ctx.info("R23", "booking confirm + verify", "covered by the booking flow checks B-06 / B-07 in this run");

  // R26 — sign-in capture from the web and from the app (each is a NEW sign-in; auth_time has 1 s resolution).
  const loginsOf = async () => activity({ action: "LOGIN", userName: ctx.me.ownerA });
  await sleep(1200);
  const web = await ctx.signInAgain("ownerA");
  if (ctx.check("R26", "Owner A signs in again (web)", web.ok, web.error)) {
    await ctx.call("ownerA", "GET", "/loggedInUser", undefined, { "User-Agent": UA_WEB });
    await ctx.call("ownerA", "GET", "/pets" + q({ pageSize: 1 }), undefined, { "User-Agent": UA_WEB }); // a page refresh
    const [latest] = await loginsOf();
    ctx.check("R26", "LOGIN recorded: password · web", latest?.loginProvider === "password" && latest?.platform === "web", JSON.stringify(latest || null).slice(0, 160));
    await sleep(1200);
    await ctx.signInAgain("ownerA");
    await ctx.call("ownerA", "GET", "/loggedInUser", undefined, { "x-milo-platform": "android", "User-Agent": "Dart/3.4 (dart:io)" });
    const list = await loginsOf();
    ctx.check("R26", "the app sign-in is recorded as android, newest first", list[0]?.platform === "android" && list[1]?.platform === "web", list.slice(0, 2).map((r) => r.platform).join(","));
    const user = first((await ctx.call("admin", "GET", "/user" + q({ useQueryFilter: true, userName: ctx.me.ownerA }))).body);
    ctx.check("R26", "Last sign-in on the user = the newest LOGIN", Number(user?.lastLoginAt) === Number(list[0]?.loginAt) && user?.lastLoginPlatform === "android", `lastLoginAt=${user?.lastLoginAt} platform=${user?.lastLoginPlatform}`);
    const perSignIn = new Map();
    list.forEach((r) => perSignIn.set(r.loginAt, (perSignIn.get(r.loginAt) || 0) + 1));
    ctx.check("R26", "refreshes add no entries (one LOGIN per sign-in)", [...perSignIn.values()].every((n) => n === 1), JSON.stringify([...perSignIn.values()]));
  }

  // R27 — activity log page: paging with Load more, a listing's activity with the admin's verify.
  const page1 = await ctx.call("admin", "GET", "/admin/activity" + q({ limit: 2 }));
  const page2 = page1.body?.nextCursor ? await ctx.call("admin", "GET", "/admin/activity" + q({ limit: 2, cursor: page1.body.nextCursor })) : null;
  const ids1 = rows(page1.body).map((r) => r.uid);
  const ids2 = page2 ? rows(page2.body).map((r) => r.uid) : [];
  const times = [...rows(page1.body), ...(page2 ? rows(page2.body) : [])].map((r) => Number(r.time));
  ctx.check("R27", "Load more: next page continues, newest first, no repeats", ids1.length === 2 && ids2.length > 0 && !ids2.some((u) => ids1.includes(u)) && times.every((t, i) => i === 0 || t <= times[i - 1]), `${ids1.length}+${ids2.length}`);
  const vet = await createVet(ctx, "ownerA");
  try {
    if (vet?.uid) {
      await ctx.call("admin", "PUT", "/admin/verify/vets" + q({ uid: vet.uid, verified: "true" }));
      const onVet = await activity({ entity: "vets", entityReference: vet.uid });
      ctx.check("R27", "the vet's activity lists the verify with the admin's name", onVet.some((r) => r.action === "verify" && r.userName === ctx.me.admin), onVet.map((r) => `${r.action}:${r.userName}`).join(","));
    } else ctx.check("R27", "test vet created", false);
  } finally {
    await deleteVet(ctx, "ownerA", vet);
  }

  // R28 — support view: lookups logged against the member, with the admin as orgUser.
  const since = Date.now() - 2000;
  await ctx.call("admin", "GET", "/pets" + q({ pageSize: 5 }), undefined, { "enable-sandbox-mode": "true", "sandbox-username": ctx.me.ownerA });
  const lookups = (await activity({ userName: ctx.me.ownerA })).filter((r) => r.sandBoxModeOn && Number(r.time) >= since);
  ctx.check("R28", "support-view lookup logged as the member, orgUser = admin", lookups.some((r) => r.orgUser === ctx.me.admin), `n=${lookups.length}`);
  ctx.info("R28", "home feed unchanged by lookups", "milo-jobs skips sandbox reads (isMemberSignalActivity); not observable in one run");

  // R29 (notification part) — trigger to a member: admin action on that member's account, no device tokens.
  const marker = `runbook-${ctx.TAG}`;
  const t = await ctx.call("admin", "POST", "/notifications/trigger", { templateKey: "GENERAL_ANNOUNCEMENT", recipients: { type: "USER", userName: ctx.me.ownerA }, params: { refId: marker }, overrides: { title: "Runbook check", body: `Runbook ${marker}` } });
  const onAccount = await activity({ entity: "user", entityReference: ctx.me.ownerA, adminOnly: "true" });
  const sent = onAccount.find((r) => r.action === "trigger");
  ctx.check("R29", "\"GENERAL_ANNOUNCEMENT to USER <member>\" on the member's account, admin action", ok(t) && sent?.userName === ctx.me.admin && sent?.description === `GENERAL_ANNOUNCEMENT to USER ${ctx.me.ownerA}`, JSON.stringify(sent || null).slice(0, 200));
  const adminEntries = await activity({ adminOnly: "true" });
  ctx.check("R29", "no device token anywhere in admin entries", adminEntries.length > 0 && !adminEntries.some((r) => /token/i.test(Object.keys(r).join(",")) || /[A-Za-z0-9_-]{20,}:[A-Za-z0-9_-]{60,}/.test(JSON.stringify(r))), `n=${adminEntries.length}`);
  const note = await waitForNotification(ctx, "ownerA", marker);
  if (note) await ctx.safe("notification", () => ctx.call("ownerA", "POST", "/notifications/delete", { notificationId: note.notificationId || note.id }));

  // R24 / R25 — suspend Owner B (Firebase disabled, sign-in refused), then lift (sign-in works again). Always lifted.
  const suspend = (value, reason) => ctx.call("admin", "PUT", "/admin/suspendUser" + q({ userName: ctx.me.ownerB, suspended: String(value), ...(reason ? { reason } : {}) }));
  try {
    const s = await suspend(true, "test");
    // The toast "Account suspended and signed out everywhere." is shown when the record says signInBlocked: true.
    if (ctx.check("R24", "admin suspends Owner B; Firebase sign-in blocked (toast: signed out everywhere)", ok(s) && first(s.body)?.signInBlocked === true, `${msg(s)} signInBlocked=${first(s.body)?.signInBlocked}`)) {
      const refused = await ctx.call("ownerB", "GET", "/pets" + q({ pageSize: 1 }));
      ctx.check("R24", "the member's next action: account suspended, with the reason", refused.body?.accountSuspended === true && refused.body?.reason === "test", msg(refused));
      const again = await ctx.signInAgain("ownerB");
      ctx.check("R24", "signing in again is refused by Firebase (account disabled)", !again.ok && /USER_DISABLED/.test(again.error || ""), again.ok ? "sign-in succeeded" : again.error);
      ctx.info("R24", "chat won't connect", "milo-auth chat authorizer (unit-tested); check in the app");
    }
  } finally {
    const lift = await suspend(false);
    ctx.check("R25", "admin lifts the suspension", ok(lift) && first(lift.body)?.suspended === false, `${msg(lift)} suspended=${first(lift.body)?.suspended}`);
    const back = await ctx.signInAgain("ownerB");
    ctx.check("R25", "Firebase account enabled: Owner B signs in again", back.ok, back.error);
    if (back.ok) {
      // Owner B has no pets ("No Record found" is a normal empty answer); use calls that always return data.
      const me = await ctx.call("ownerB", "GET", "/loggedInUser");
      const feed = await ctx.call("ownerB", "GET", "/vets" + q({ useQueryFilter: true, pageSize: 1 }));
      ctx.check("R25", "and uses the app normally", ok(me) && first(me.body)?.suspended !== true && feed.body?.accountSuspended !== true && !isErr(feed), `${msg(me)} / ${msg(feed)}`);
    }
  }
};

export const FLOWS = [
  ["guest", flowGuest], ["accounts", flowAccounts], ["booking", flowBooking], ["matching", flowMatching],
  ["adoption", flowAdoption], ["lostfound", flowLostFound], ["community", flowCommunity], ["reviews", flowReviews],
  ["shop", flowShop], ["report-user", flowReportUser], ["notifications", flowNotifications], ["search", flowSearch], ["home", flowHome],
  ["petservices", flowPetServices], ["mastercontrols", flowMasterControls], ["oversight", flowOversight],
  ["audit", flowAudit], ["runbook", flowRunbook], // keep last (they suspend Owner B)
];
