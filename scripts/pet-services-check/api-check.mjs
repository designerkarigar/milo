// Live check of every /petServices request the dashboard makes, against a running API (dev by default), as an admin.
// Read-only: the only writes are requests the backend must REFUSE (stale settings version, bad filters, unknown
// items), and the check verifies nothing changed. Records to read are discovered, not hard-coded.
//
//   node scripts/pet-services-check/api-check.mjs --credentials-file=<json {username,password}> [--api=<base url ending /v1>]
//
// Exit code 0 = all passed, 1 = a check failed, 2 = could not sign in. Never prints tokens or signed URLs.
import { resolveAdminToken } from "../page-audit/admin-auth.mjs";

const arg = (name, fallback) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || `=${fallback ?? ""}`).split("=").slice(1).join("=");
const API = arg("api", "https://st40k7zbg3.execute-api.ap-south-1.amazonaws.com/v1").replace(/\/+$/, "");

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
};
const skip = (name, why) => console.log(`SKIP ${name} — ${why}`);

let token;
try {
  token = await resolveAdminToken(API);
} catch (err) {
  console.error(err.message);
  process.exit(2);
}
if (!token) {
  console.error("Give --credentials-file=<json {username,password}> or --token-file=<file>.");
  process.exit(2);
}

const clean = (q) => Object.fromEntries(Object.entries(q || {}).filter(([, v]) => v !== undefined && v !== null && v !== ""));
const ps = async (method, action, { query, body } = {}) => {
  const qs = new URLSearchParams(clean(query)).toString();
  const res = await fetch(`${API}/petServices/${action}${qs ? `?${qs}` : ""}`, { method, headers: { "Content-Type": "application/json", token }, body: method === "GET" ? undefined : JSON.stringify(body || {}) });
  const json = await res.json().catch(() => null);
  return { http: res.status, ...((json && json.response) || json || {}) };
};
const list = (r) => (Array.isArray(r.record) ? r.record : []);

// ── Session (the dashboard's access check) ────────────────────────────────────────────────────────
const me = ((await (await fetch(`${API}/loggedInUser`, { headers: { token } })).json()).response || {}).record || {};
check("session: /loggedInUser has userName and role admin", Boolean(me.userName) && (me.role === "admin" || me.customRole === "admin"), `role=${me.role || me.customRole}`);

// ── W2 queue ──────────────────────────────────────────────────────────────────────────────────────
const stats = await ps("GET", "getAgentQueueStats");
check("queue counters for both record types", stats.status === "ok" && stats.record?.PET_REGISTRATION && stats.record?.INSURANCE_APPLICATION);
for (const [action, statuses] of [["listPetRegistrations", ["PENDING_VERIFICATION", "VERIFIED", "REJECTED", "REVOKED"]], ["listInsuranceApplications", ["SUBMITTED", "UNDER_REVIEW", "POLICY_ISSUED"]]]) {
  for (const scope of [{ unassigned: "true" }, { assignedTo: me.userName }, {}]) {
    const r = await ps("GET", action, { query: { ...scope, status: statuses[0], pageNo: 0, pageSize: 20 } });
    check(`${action} ${JSON.stringify(scope)}`, r.status === "ok" && Array.isArray(r.record), `${list(r).length} row(s)`);
  }
  const bad = await ps("GET", action, { query: { status: "NOT_A_STATUS" } });
  check(`${action} refuses an unknown status`, bad.status === "error");
}
const allApps = list(await ps("GET", "listInsuranceApplications", { query: { pageNo: 0, pageSize: 100 } }));
check("applications without a status filter never include drafts", allApps.every((a) => a.status !== "DRAFT"), `${allApps.length} row(s)`);
const unknownClaim = await ps("PUT", "claimWorkItem", { body: { entityType: "PET_REGISTRATION", uid: "does-not-exist" } });
check("claim of an unknown item is refused", unknownClaim.status === "error", unknownClaim.message);
const badType = await ps("PUT", "claimWorkItem", { body: { entityType: "BOOKING", uid: "x" } });
check("claim with a non-queue entity type is refused", badType.status === "error", badType.message);

// ── W2 certificate detail ─────────────────────────────────────────────────────────────────────────
const reg = list(await ps("GET", "listPetRegistrations", { query: { pageNo: 0, pageSize: 1 } }))[0];
if (reg) {
  const r = await ps("GET", "getPetRegistration", { query: { uid: reg.uid } });
  check("registration detail with canOpenDocuments and staff fields", r.status === "ok" && typeof r.canOpenDocuments === "boolean" && Array.isArray(r.record?.statusHistory) && "flags" in r.record);
  const byPet = list(await ps("GET", "listPetRegistrations", { query: { petId: reg.petId, pageNo: 0, pageSize: 100 } }));
  check("registrations by pet carry isActiveRegistration (quote gate)", byPet.length > 0 && byPet.every((x) => typeof x.isActiveRegistration === "boolean"));
  const doc = (r.record?.documents || [])[0];
  if (doc) {
    const link = await ps("GET", "getDocumentUrl", { query: { path: doc.storagePath, entityType: "PET_REGISTRATION", uid: reg.uid } });
    check("certificate document link (admin)", link.status === "ok" && /^https:\/\//.test(link.record?.url || ""));
  }
  const wrong = await ps("PUT", "reviewPetRegistration", { body: { uid: reg.uid, status: "NOT_A_STATUS" } });
  check("an invalid review status is refused with allowed moves", wrong.status === "error" && Array.isArray(wrong.allowedStatuses), wrong.message);
} else skip("registration detail", "no registrations on this API yet");
const missingReg = await ps("GET", "getPetRegistration", { query: { uid: "does-not-exist" } });
check("unknown registration → not found", missingReg.status === "error");

// ── W3 application + policy ───────────────────────────────────────────────────────────────────────
const issued = list(await ps("GET", "listInsuranceApplications", { query: { status: "POLICY_ISSUED", pageNo: 0, pageSize: 1 } }))[0];
if (issued) {
  const a = await ps("GET", "getInsuranceApplication", { query: { uid: issued.uid } });
  check("application detail", a.status === "ok" && a.record?.policyId && Array.isArray(a.record?.quotes));
  check("accepted quote resolvable (payment form amount)", (a.record?.quotes || []).some((q) => q.quoteId === a.record.acceptedQuoteId && typeof q.premium?.amount === "number"));
  const p = await ps("GET", "getInsurancePolicy", { query: { uid: a.record.policyId } });
  check("policy card", p.status === "ok" && Boolean(p.record?.policyNumber) && Array.isArray(p.record?.documents));
  const pd = (p.record?.documents || [])[0];
  if (pd) {
    const link = await ps("GET", "getDocumentUrl", { query: { path: pd.storagePath, entityType: "INSURANCE_POLICY", uid: p.record.uid } });
    check("policy PDF link", link.status === "ok" && /^https:\/\//.test(link.record?.url || ""));
    if (link.record?.url) check("policy PDF link opens", (await fetch(link.record.url)).status === 200);
  }
  const upload = await ps("POST", "createPolicyUploadUrl", { body: { uid: issued.uid, documentTypeCode: "POLICY_DOCUMENT", contentType: "application/pdf" } });
  check("no new policy uploads once issued", upload.status === "error", upload.message);
  const move = await ps("PUT", "updateInsuranceApplicationStatus", { body: { uid: issued.uid, status: "UNDER_REVIEW" } });
  check("no status moves once issued", move.status === "error", move.message);
} else skip("application + policy", "no issued policy on this API yet");
const badMove = await ps("PUT", "updateInsuranceApplicationStatus", { body: { uid: "x", status: "PAID" } });
check("PAID is not a plain status move (payment has its own action)", badMove.status === "error", badMove.message);
const reqs = await ps("GET", "listDocumentRequirements", { query: { process: "POLICY_ISSUANCE" } });
check("issue-policy form requirements", reqs.status === "ok" && list(reqs).every((r) => r.documentTypeCode && Array.isArray(r.allowedMimeTypes)), list(reqs).map((r) => `${r.documentTypeCode} ${r.maxSizeMB}MB`).join(", "));

// ── W4 desk ───────────────────────────────────────────────────────────────────────────────────────
const centers = list(await ps("GET", "searchAppointmentCenters", { query: { limit: 50 } }));
check("center picker", centers.length > 0, `${centers.length} active center(s)`);
const c = centers[0];
if (c) {
  const now = Date.now();
  const day = await ps("GET", "listAppointments", { query: { centerId: c.uid, from: now - 30 * 864e5, to: now + 30 * 864e5, pageNo: 0, pageSize: 100, sortOrder: "asc" } });
  const rows = list(day);
  check("appointments day view (center + range)", day.status === "ok" && rows.every((a) => a.serviceUID === c.uid && a.bookingStatus), `${rows.length} appointment(s)`);
  check("appointments ascending by time", rows.every((a, i) => i === 0 || Number(rows[i - 1].appointmentAt) <= Number(a.appointmentAt)));
  const slots = await ps("GET", "getAppointmentAvailability", { query: { centerId: c.uid, appointmentType: (c.appointmentTypes || [])[0], from: new Date().toISOString().slice(0, 10), days: 7 } });
  check("reschedule slot picker", slots.status === "ok" && Array.isArray(slots.record?.days), slots.record?.timezone);
  const badRange = await ps("GET", "listAppointments", { query: { centerId: c.uid, from: "yesterday" } });
  check("a non-numeric date range is refused", badRange.status === "error", badRange.message);
} else skip("appointments desk", "no active centers");

// ── W5 setup ──────────────────────────────────────────────────────────────────────────────────────
const health = await ps("GET", "getPetServicesHealth");
check("readiness card", health.status === "ok" && typeof health.record?.ready === "boolean", `ready=${health.record?.ready}; failing: ${(health.record?.checks || []).filter((x) => !x.ok).map((x) => x.name).join(", ") || "none"}`);
const types = list(await ps("GET", "listDocumentTypes"));
check("document catalog", types.length > 0 && types.every((t) => t.code && t.status), `${types.length} type(s)`);
for (const process of ["APPOINTMENT_BOOKING", "REGISTRATION_CERTIFICATE", "INSURANCE_APPLICATION", "POLICY_ISSUANCE"]) {
  const s = await ps("GET", "getAppSetting", { query: { key: `DOCUMENT_REQUIREMENTS.${process}` } });
  check(`requirements ${process}`, s.status === "ok" && Number.isInteger(s.record?.version), `version ${s.record?.version}`);
  if (s.status === "ok" && s.record.version > 0) {
    const stale = await ps("PUT", "saveAppSetting", { body: { key: s.record.key, value: s.record.value, expectedVersion: s.record.version - 1 } });
    const after = await ps("GET", "getAppSetting", { query: { key: s.record.key } });
    check(`requirements ${process}: stale version refused, nothing changed`, stale.status === "error" && /changed by someone else/i.test(stale.message || "") && after.record?.version === s.record.version);
  }
}
check("appointment types", list(await ps("GET", "listAppointmentTypes")).every((t) => t.slotPolicy && t.allowedDepartments));
check("closed centers are listable by admins", (await ps("GET", "searchAppointmentCenters", { query: { limit: 50, status: "INACTIVE" } })).status === "ok");
const badType2 = await ps("POST", "saveDocumentType", { body: { code: "x" } });
check("an invalid document type is refused", badType2.status === "error", badType2.message);
const wrongMethod = await ps("GET", "saveDocumentType");
check("wrong HTTP method is refused", wrongMethod.status === "error" && /method/i.test(wrongMethod.message || ""));

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
