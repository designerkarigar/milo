// Finds records whose images don't load (404 / blocked / not an image) — TEST_PLAN F-2.
//   node scripts/data-checks/broken-images.mjs --credentials-file=<admin-credentials.json> | --token-file=<admin-token.txt>
//        [--api=<base url>] [--only=events,places] [--fix]
// Read-only unless --fix: then broken entries are removed from each record's photos[] (dev/test API only; refused on prod).
// Writes output/broken-images.json + output/broken-images.md (gitignored). Tokens are never printed.
//
// Each URL is tested the way the web app loads it (relative keys → CloudFront, full URLs as stored). A URL is broken
// when the request fails, returns ≥ 400, or returns a non-image body (S3/CloudFront XML errors → Chrome's ORB block).
// For raw S3 URLs that fail, the CloudFront address of the same object is tried too ("fixable by URL rewrite").
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveAdminToken } from "../page-audit/admin-auth.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "output");
const arg = (name, def) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || "").split("=").slice(1).join("=") || def;
const API = arg("api", "https://st40k7zbg3.execute-api.ap-south-1.amazonaws.com/v1");
const CLOUDFRONT = "https://dxs4knkzcnr3x.cloudfront.net/";
const only = arg("only", "").split(",").filter(Boolean);

// Collections the web shows images for. `path` = list endpoint; `owner` = field naming who to contact.
const COLLECTIONS = [
  { key: "events", path: "/web/events", auth: false },
  // Not blogs: their photos[] holds the post's HTML body file; thumbnails come from images inside that HTML.
  { key: "vets", path: "/vets" },
  { key: "creches", path: "/creches" },
  { key: "ngo", path: "/ngo" },
  { key: "services", path: "/services" },
  { key: "activists", path: "/activists" },
  { key: "market", path: "/market" },
  { key: "places", path: "/managePlaces/list", single: true },
  { key: "lostAndFound", path: "/lostAndFound" },
  { key: "staticZeal", path: "/staticZeal" },
  { key: "pets", path: "/pets" },
  { key: "user", path: "/user", keyOf: (r) => r.userName || r.uid },
];

const token = await resolveAdminToken(API);
if (!token) {
  console.error("usage: node broken-images.mjs --credentials-file=<admin-credentials.json> | --token-file=<admin-token.txt>");
  process.exit(2);
}

const getRows = async (path, auth = true) => {
  try {
    const r = await fetch(API + path, { headers: auth ? { token } : {} });
    const j = await r.json();
    const b = j.response ?? j;
    return Array.isArray(b.record) ? b.record : b.record ? [b.record] : [];
  } catch {
    return [];
  }
};
const sep = (p) => (p.includes("?") ? "&" : "?");
const listAll = async (c) => {
  if (c.single || c.auth === false) return getRows(`${c.path}${sep(c.path)}pageSize=9999`, c.auth !== false);
  const [others, own] = await Promise.all([getRows(`${c.path}?useQueryFilter=true&pageSize=9999`), getRows(`${c.path}?useQueryFilter=false&pageSize=9999`)]);
  const keyOf = c.keyOf || ((r) => r.uid);
  const map = new Map();
  [...others, ...own].forEach((r) => r && keyOf(r) && !map.has(keyOf(r)) && map.set(keyOf(r), r));
  return [...map.values()];
};

// Every image reference on a record: [field, url]
const imageRefs = (r) => {
  const refs = [];
  const add = (field, v) => {
    const url = typeof v === "string" ? v : v && typeof v === "object" ? v.url : "";
    if (url && typeof url === "string" && !url.startsWith("data:")) refs.push([field, url.trim()]);
  };
  (Array.isArray(r.photos) ? r.photos : []).forEach((p, i) => {
    // Blog posts keep their HTML body in photos[] (type "content") — not an image.
    if (p?.type === "content" || /\.html?(\?|$)/i.test(typeof p === "string" ? p : p?.url || "")) return;
    add(`photos[${i}]${p?.isProfile ? " (profile)" : ""}${p?.type ? ` (${p.type})` : ""}`, p);
  });
  add("profilePhoto", r.profilePhoto);
  add("photo", r.photo);
  add("image", typeof r.image === "string" && r.image.length < 2048 ? r.image : "");
  add("coverPhoto", r.coverPhoto);
  (Array.isArray(r.files) ? r.files : []).forEach((f, i) => f?.type !== "VIDEO" && add(`files[${i}]`, f));
  (Array.isArray(r.reunionPhotos) ? r.reunionPhotos : []).forEach((p, i) => add(`reunionPhotos[${i}]`, p));
  return refs;
};

// Same resolution as src/utils/Functions/Others/resolveS3Url.js: keys and raw S3 URLs → CloudFront, others as stored.
const encodeKey = (p) => p.replace(/^\/+/, "").split("/").filter(Boolean).map((s) => { try { return encodeURIComponent(decodeURIComponent(s)); } catch { return encodeURIComponent(s); } }).join("/");
const resolveUrl = (u) => {
  if (!/^https?:\/\//.test(u)) return CLOUDFRONT + encodeKey(u);
  const key = s3Key(u);
  return key ? CLOUDFRONT + encodeKey(key) : u;
};
function s3Key(u) {
  try {
    const p = new URL(u);
    const segs = p.pathname.split("/").filter(Boolean);
    if (p.hostname.startsWith("s3.") && p.hostname.endsWith(".amazonaws.com") && segs.length >= 2) return segs.slice(1).join("/");
    if (/^[^.]+\.s3[.-][a-z0-9-]+\.amazonaws\.com$/i.test(p.hostname)) return segs.join("/");
  } catch { /* not a URL */ }
  return "";
}

const probe = async (url) => {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 15000);
    const r = await fetch(url, { headers: { Range: "bytes=0-0" }, signal: ctrl.signal, redirect: "follow" });
    clearTimeout(t);
    const type = r.headers.get("content-type") || "";
    await r.body?.cancel().catch(() => {});
    if (r.status >= 400) return { ok: false, why: `HTTP ${r.status}` };
    if (!/^(image|application\/octet-stream|binary)/i.test(type)) return { ok: false, why: `not an image (${type || "no content-type"})` };
    return { ok: true };
  } catch (err) {
    return { ok: false, why: err.name === "AbortError" ? "timeout" : `network: ${err.cause?.code || err.message}` };
  }
};

// Small worker pool so hundreds of URLs don't open at once.
const pool = async (items, n, fn) => {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
};

const findings = [];
const summary = [];
const cache = new Map();
const check = (url) => { if (!cache.has(url)) cache.set(url, probe(url)); return cache.get(url); };

for (const c of COLLECTIONS) {
  if (only.length && !only.includes(c.key)) continue;
  const records = (await listAll(c)).filter((r) => !r.removed);
  const refs = records.flatMap((r) => imageRefs(r).map(([field, raw]) => ({ r, field, raw, url: resolveUrl(raw) })));
  const results = await pool(refs, 8, async (ref) => ({ ...ref, res: await check(ref.url) }));
  let broken = 0;
  for (const x of results) {
    if (x.res.ok) continue;
    broken += 1;
    const isVideo = /video\//.test(x.res.why);
    findings.push({
      collection: c.key,
      uid: (c.keyOf || ((r) => r.uid))(x.r),
      name: x.r.name || x.r.title || x.r.heading || x.r.firstName || "",
      owner: x.r.userName || x.r.createdBy || "",
      field: x.field,
      url: x.url,
      problem: isVideo ? "a video stored as a photo" : x.res.why,
      fix: isVideo
        ? "move to a video field or remove from photos[]"
        : x.url.startsWith(CLOUDFRONT)
          ? "re-upload or remove (file missing from the bucket)"
          : /firebasestorage|googleapis/.test(x.url)
            ? "re-upload or remove (Firebase Storage file gone / no access)"
            : "re-upload or remove",
    });
  }
  summary.push({ collection: c.key, records: records.length, images: refs.length, broken });
  console.log(`${c.key.padEnd(13)} records=${String(records.length).padStart(4)} images=${String(refs.length).padStart(4)} broken=${broken}`);
}

// ── --fix: drop broken references from photos[] (dev / test data only) ─────────────────────────────────────────
// Writes the full photo list the way the web does (PUT replaces photos[]; the cover = isProfile, which reads return
// as `profilePhoto`, is put back first). Only photos[] / profilePhoto entries are touched; every other field is kept.
const FIXABLE = { lostAndFound: "/lostAndFound", pets: "/pets", ngo: "/ngo", vets: "/vets", creches: "/creches", services: "/services", market: "/market" };
const fixes = [];
if (process.argv.includes("--fix")) {
  if (/snck1wl3pb/.test(API)) {
    console.error("--fix refuses to run against the production API.");
    process.exit(2);
  }
  const byRecord = new Map();
  findings.filter((f) => FIXABLE[f.collection]).forEach((f) => {
    const k = `${f.collection}\u0000${f.uid}`;
    if (!byRecord.has(k)) byRecord.set(k, { collection: f.collection, uid: f.uid, urls: new Set() });
    byRecord.get(k).urls.add(f.url);
  });
  for (const { collection, uid, urls } of byRecord.values()) {
    const base = `${FIXABLE[collection]}/${encodeURIComponent(uid)}`;
    const [record] = await getRows(base);
    if (!record) { fixes.push({ collection, uid, result: "record not found" }); continue; }
    const isBroken = (p) => urls.has(resolveUrl(typeof p === "string" ? p : p?.url || ""));
    const cover = record.profilePhoto && typeof record.profilePhoto === "object" ? record.profilePhoto : typeof record.profilePhoto === "string" ? { url: record.profilePhoto } : null;
    const rest = (Array.isArray(record.photos) ? record.photos : []).map((p) => (typeof p === "string" ? { url: p } : p)).filter((p) => p?.url);
    const all = [...(cover && !rest.some((p) => p.url === cover.url) ? [{ ...cover, isProfile: true }] : []), ...rest];
    const kept = all.filter((p) => !isBroken(p));
    if (kept.length === all.length) { fixes.push({ collection, uid, result: "nothing to remove" }); continue; }
    // Keep the existing cover if it survived; otherwise the first remaining photo becomes the cover.
    const hasCover = kept.some((p) => p.isProfile);
    const photos = kept.map((p, i) => ({ ...p, isProfile: hasCover ? Boolean(p.isProfile) : i === 0 }));
    const r = await fetch(API + base, { method: "PUT", headers: { token, "Content-Type": "application/json" }, body: JSON.stringify({ photos }) });
    const j = await r.json().catch(() => ({}));
    const res = j.response ?? j;
    const [after] = await getRows(base);
    const afterAll = [...(after?.profilePhoto ? [after.profilePhoto] : []), ...(after?.photos || [])].map((p) => (typeof p === "string" ? p : p?.url));
    const ok = res?.status === "ok" && afterAll.length === photos.length && !afterAll.some((u) => isBroken(u));
    fixes.push({ collection, uid, removed: all.length - kept.length, kept: kept.length, result: ok ? "fixed" : `CHECK: ${res?.status} ${res?.message || ""} after=${afterAll.length}` });
    console.log(`fix ${collection}/${uid}: removed ${all.length - kept.length}, kept ${kept.length} → ${fixes[fixes.length - 1].result}`);
  }
}

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "broken-images.json"), JSON.stringify({ generatedAt: new Date().toISOString(), api: API, summary, findings, fixes }, null, 2));
const md = [
  `# Broken images — ${new Date().toISOString()}`,
  "",
  `API: ${API}. ${fixes.length ? `--fix ran: ${fixes.filter((f) => f.result === "fixed").length} record(s) fixed (see broken-images.json → fixes).` : "Read-only scan; nothing was changed."}`,
  "",
  "| Collection | Records | Images | Broken |",
  "|---|---|---|---|",
  ...summary.map((s) => `| ${s.collection} | ${s.records} | ${s.images} | ${s.broken} |`),
  "",
  "## Records to fix",
  "",
  "| Collection | Record | Owner | Field | Problem | Suggested fix | URL |",
  "|---|---|---|---|---|---|---|",
  ...findings.map((f) => `| ${f.collection} | ${f.uid}${f.name ? ` (${String(f.name).replace(/\|/g, "/").slice(0, 40)})` : ""} | ${f.owner} | ${f.field} | ${f.problem} | ${f.fix} | ${f.url.slice(0, 90)}${f.url.length > 90 ? "…" : ""} |`),
].join("\n");
writeFileSync(join(OUT, "broken-images.md"), md);
console.log(`\n${findings.length} broken image reference(s) → scripts/data-checks/output/broken-images.md`);
process.exit(0);
