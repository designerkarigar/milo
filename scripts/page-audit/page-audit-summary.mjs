// Summarises the page audit → output/page-audit-summary.md (matrix: pages × checks; findings per check).
//   node scripts/page-audit/page-audit-summary.mjs [results file name in output/]
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = join(dirname(fileURLToPath(import.meta.url)), "output");
const results = JSON.parse(readFileSync(join(HERE, process.argv[2] || "page-audit-results.json"), "utf8"))
  .filter((r) => typeof r.finalPath === "string" && r.audit && !r.audit.__error);
const SIGNED_IN = new Set(["/match-making", "/match-making/requests", "/notifications", "/notifications/open", "/profile", "/favourites", "/search", "/adoption-requests",
  "/list-your-business", "/my-listings", "/provider-bookings", "/community", "/my-pets", "/my-bookings", "/add-pet/capture", "/add-pet/name", "/add-pet/profile",
  "/booking-checkout", "/vet-booking-checkout", "/places", "/pet-services", "/marketplace", "/pet-insurance"]);
const base = (p) => p.split("?")[0];
const label = (p) => base(p).replace(/\/[0-9a-f-]{16,}|\/[a-z]+-[a-z]+-\d{8,}|\/\d{3,}[-\d]*/gi, "/:id");
// /pet/:id is not here: signed-out visitors get a sign-in prompt on the page itself (audited like a public page).
const isSignedInPage = (p) => SIGNED_IN.has(base(p)) || /^\/my-listings\/catalog\//.test(p) || /^\/pet-insurance\//.test(p);

const cutOff = (r) => r.audit.clipped.filter((c) => c.right > 0 && c.left < r.audit.viewport);
const CHECKS = {
  "WEB-01": ["No JS exceptions", (r) => r.exceptions.length === 0, (r) => r.exceptions],
  "WEB-02": ["No console errors", (r) => r.consoleErrors.length === 0, (r) => r.consoleErrors],
  "WEB-03": ["No failed asset requests", (r) => r.failedRequests.length === 0 && !r.httpErrors.some((h) => !/ API /.test(h)), (r) => [...r.failedRequests, ...r.httpErrors.filter((h) => !/ API /.test(h))]],
  "WEB-03b": ["No API errors (4xx/5xx)", (r) => !r.httpErrors.some((h) => / API /.test(h)), (r) => r.httpErrors.filter((h) => / API /.test(h))],
  "WEB-04": ["Title + meta description", (r) => Boolean(r.audit.title && !/^react app$/i.test(r.audit.title)) && r.audit.metaDescription, (r) => [`title="${r.audit.title}" meta=${r.audit.metaDescription}`]],
  "WEB-05": ["Exactly one h1", (r) => r.audit.h1 === 1, (r) => [`h1 count ${r.audit.h1}`]],
  "WEB-06": ["No horizontal scroll", (r) => r.audit.pageScrollWidth <= r.audit.viewport, (r) => [`scrollWidth ${r.audit.pageScrollWidth} > ${r.audit.viewport}`]],
  // Only content cut by the screen edge counts; an element parked entirely off-screen (closed off-canvas sidebar) is hidden on purpose.
  "WEB-07": ["No clipped content", (r) => cutOff(r).length === 0, (r) => cutOff(r).map((c) => `${c.el} [${c.left}..${c.right}] "${c.text}"`)],
  "WEB-08": ["Images load + alt", (r) => r.audit.brokenImages.length === 0 && r.audit.imagesNoAlt.length === 0, (r) => [...r.audit.brokenImages.map((s) => "broken " + s), ...r.audit.imagesNoAlt.map((s) => "no alt " + s)]],
  "WEB-09": ["Valid links", (r) => r.audit.badLinks.length === 0 && r.audit.unknownRouteLinks.length === 0, (r) => [...r.audit.badLinks.map((s) => "bad href " + s), ...r.audit.unknownRouteLinks.map((s) => "no route " + s)]],
  "WEB-10": ["Form fields labelled", (r) => r.audit.unlabeledFieldCount === 0, (r) => r.audit.unlabeledFields],
  "WEB-11": ["Controls have names", (r) => r.audit.unnamedControls.length === 0, (r) => r.audit.unnamedControls],
  "WEB-12": ["No duplicate ids", (r) => r.audit.duplicateIds.length === 0, (r) => r.audit.duplicateIds],
  "WEB-13": ["lang + viewport meta", (r) => Boolean(r.audit.lang) && r.audit.viewportMeta, (r) => [`lang="${r.audit.lang}" viewport=${r.audit.viewportMeta}`]],
  "WEB-14": ["Tap targets ≥24px (mobile)", (r) => r.width >= 700 || r.audit.smallTargets.length === 0, (r) => r.audit.smallTargets],
  "WEB-15": ["Controls not covered", (r) => r.audit.coveredControls.length === 0, (r) => r.audit.coveredControls],
  "WEB-16": ["Loads < 5 s (dev build)", (r) => (r.audit.loadMs || 0) < 5000, (r) => [`load ${r.audit.loadMs} ms`]],
  "WEB-17": ["No text < 12px", (r) => r.audit.tinyText.length === 0, (r) => r.audit.tinyText],
  "WEB-18": ["Keyboard: focusable, no +tabindex", (r) => r.audit.positiveTabindex.length === 0 && r.audit.focusable > 0, (r) => [...r.audit.positiveTabindex.map((s) => "tabindex>0 " + s), r.audit.focusable ? null : "no focusable elements"].filter(Boolean)],
};
const ids = Object.keys(CHECKS);

const pages = new Map();
for (const r of results) {
  const key = r.group + " " + label(r.path);
  if (!pages.has(key)) pages.set(key, { group: r.group, label: label(r.path), path: r.path, runs: [] });
  pages.get(key).runs.push(r);
}

const findings = Object.fromEntries(ids.map((id) => [id, new Map()]));
const special = [];
const rows = [];
let auditErrors = [];
for (const p of pages.values()) {
  const redirected = p.runs.every((r) => base(r.finalPath) !== base(p.path));
  const signedInOnly = p.group === "public" && isSignedInPage(p.path);
  const is404Test = p.path === "/this-page-does-not-exist";
  if (p.runs.some((r) => !r.audit || r.audit.__error)) auditErrors.push(`${p.label}: ${p.runs.map((r) => r.audit?.__error).filter(Boolean)[0]}`);
  if (signedInOnly) {
    const ok = p.runs.every((r) => base(r.finalPath) !== base(p.path));
    special.push({ id: "WEB-19", page: p.label, ok, detail: ok ? `redirects to ${base(p.runs[0].finalPath)}` : `stays on ${p.runs[0].finalPath} (expected redirect)` });
    rows.push({ group: p.group, page: p.label, cells: ids.map(() => "—"), note: ok ? "signed-in page: redirect ✅ (content audited in the member group)" : "signed-in page: NO redirect ❌" });
    continue;
  }
  if (redirected) {
    // Any other page that sends the visitor elsewhere: what was measured is the target page, so no content results.
    special.push({ id: "REDIRECT", page: p.label, ok: true, detail: `redirects to ${base(p.runs[0].finalPath)} (${p.group})` });
    rows.push({ group: p.group, page: p.label, cells: ids.map(() => "—"), note: `redirects to ${base(p.runs[0].finalPath)} — not audited in this group` });
    continue;
  }
  if (is404Test) {
    const ok = p.runs.every((r) => r.audit?.is404);
    special.push({ id: "WEB-20", page: p.label, ok, detail: ok ? "404 page shown" : "no 404 page" });
  }
  const cells = ids.map((id) => {
    const [, pass, detail] = CHECKS[id];
    const failing = p.runs.filter((r) => r.audit && !r.audit.__error && !pass(r));
    for (const r of failing) for (const d of detail(r)) {
      const k = d;
      const m = findings[id];
      if (!m.has(k)) m.set(k, new Set());
      m.get(k).add(`${p.label} @${r.width}`);
    }
    if (!failing.length) return "✅";
    return "❌" + (failing.length < p.runs.length ? " " + failing.map((r) => r.width).join("/") : "");
  });
  rows.push({ group: p.group, page: p.label + (redirected ? ` (→ ${base(p.runs[0].finalPath)})` : ""), cells, note: "" });
}

// title uniqueness across audited public pages
const titles = new Map();
for (const p of pages.values()) {
  if (p.group !== "public" || isSignedInPage(p.path)) continue;
  const t = p.runs[0].audit?.title || "";
  titles.set(t, [...(titles.get(t) || []), p.label]);
}
const dupTitles = [...titles.entries()].filter(([, v]) => v.length > 1);

const totals = Object.fromEntries(ids.map((id) => [id, rows.filter((r) => r.cells[ids.indexOf(id)].startsWith("❌")).length]));
let md = `# Page audit results\n\nGenerated ${new Date().toISOString()} · ${results.length} page loads · widths ${[...new Set(results.map((r) => r.width))].join(", ")} px\n\n`;
md += `## Matrix\n\n| Group | Page | ${ids.join(" | ")} | Note |\n|---|---|${ids.map(() => "---").join("|")}|---|\n`;
for (const r of rows) md += `| ${r.group} | \`${r.page}\` | ${r.cells.join(" | ")} | ${r.note} |\n`;
md += `| | **pages failing** | ${ids.map((id) => totals[id]).join(" | ")} | |\n\n`;
md += `## Route checks\n\n` + special.map((s) => `- ${s.id} \`${s.page}\`: ${s.ok ? "✅" : "❌"} ${s.detail}`).join("\n") + "\n\n";
if (dupTitles.length) md += `## Duplicate page titles\n\n` + dupTitles.map(([t, v]) => `- "${t}" on ${v.length} pages: ${v.join(", ")}`).join("\n") + "\n\n";
md += `## Findings by check\n\n`;
for (const id of ids) {
  const m = findings[id];
  if (!m.size) continue;
  md += `### ${id} ${CHECKS[id][0]} — ${m.size} distinct finding(s)\n`;
  for (const [d, where] of [...m.entries()].slice(0, 25)) md += `- ${d.replace(/\|/g, "\\|")} — ${[...where].slice(0, 6).join(", ")}${where.size > 6 ? ` +${where.size - 6}` : ""}\n`;
  md += "\n";
}
if (auditErrors.length) md += `## Audit errors\n\n${auditErrors.map((e) => "- " + e).join("\n")}\n`;
writeFileSync(join(HERE, "page-audit-summary.md"), md);
console.log(`pages: ${rows.length} · page loads: ${results.length}`);
console.log("pages failing per check:", JSON.stringify(totals));
console.log("route checks:", special.map((s) => `${s.id} ${s.page} ${s.ok ? "ok" : "FAIL"}`).join(" | "));
console.log("audit errors:", auditErrors.length);
