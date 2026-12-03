// Collects real record ids from the API (admin) for the detail pages the page audit visits.
//   node scripts/page-audit/audit-ids.mjs --credentials-file=<admin-credentials.json> | --token-file=<admin-token.txt>
//        [--api=<base url>]
// Writes output/audit-ids.json. Credentials / token files live outside the repo and are never committed.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveAdminToken } from "./admin-auth.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "output");
const arg = (name, def) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || "").split("=").slice(1).join("=") || def;
const B = arg("api", "https://st40k7zbg3.execute-api.ap-south-1.amazonaws.com/v1");
const token = await resolveAdminToken(B);
if (!token) {
  console.error("usage: node audit-ids.mjs --credentials-file=<admin-credentials.json> | --token-file=<admin-token.txt>");
  process.exit(2);
}

const get = async (path, auth = true) => {
  try {
    const r = await fetch(B + path, { headers: auth ? { token } : {} });
    const j = await r.json();
    const b = j.response ?? j;
    return Array.isArray(b.record) ? b.record : b.record ? [b.record] : [];
  } catch {
    return [];
  }
};
const first = (rows, key = "uid") => rows.find((r) => r && r[key])?.[key] || null;

const ids = {
  blog: first(await get("/web/blogs?pageSize=5", false)),
  event: first(await get("/web/events?pageSize=5", false)),
  vet: first(await get("/vets?useQueryFilter=true&pageSize=5")),
  creche: first(await get("/creches?useQueryFilter=true&pageSize=5")),
  ngo: first(await get("/ngo?useQueryFilter=true&pageSize=5")),
  service: first(await get("/services?useQueryFilter=true&pageSize=5")),
  place: first(await get("/managePlaces/list")),
  market: first(await get("/market?useQueryFilter=true&pageSize=5")),
  report: first(await get("/lostAndFound?useQueryFilter=true&pageSize=5")),
  pet: first(await get("/pets?useQueryFilter=true&pageSize=5")),
  user: first(await get("/user?useQueryFilter=true&pageSize=5"), "userName"),
};
const booking = (await get("/bookings?useQueryFilter=true&pageSize=5"))[0];
ids.bookingUid = booking?.uid || null;
ids.bookingType = booking?.serviceType || null;
if (ids.report) ids.sighting = first(await get(`/reports/${encodeURIComponent(ids.report)}/sightings`));

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "audit-ids.json"), JSON.stringify(ids, null, 2));
console.log(Object.entries(ids).map(([k, v]) => `${k}=${v ? "ok" : "MISSING"}`).join(" "));
