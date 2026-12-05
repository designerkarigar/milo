// Standard web-page audit for every milo-web route (headless Chrome via the DevTools protocol).
//   node scripts/page-audit/page-audit.mjs --credentials-file=<admin-credentials.json> | --token-file=<admin-token.txt>
//        [--member-credentials-file=<json { email, password }>] [--only=public|admin|member]
//        [--widths=1280,768,390] [--paths=/a,/b] [--resume] [--app=http://localhost:3000] [--cdp=http://127.0.0.1:9333]
// Needs: the dev server running, Chrome started with --remote-debugging-port, output/audit-ids.json (audit-ids.mjs).
// Public routes run signed out; admin routes run with the Cognito admin token (put in localStorage, never printed).
// Writes output/page-audit-results*.json; summarise with page-audit-summary.mjs. See TEST_PLAN.md §8.
//
// Checks (ids used in TEST_PLAN.md §8):
//  WEB-01 no uncaught JS exceptions          WEB-11 buttons / links have an accessible name
//  WEB-02 no console errors (incl. React)    WEB-12 no duplicate element ids
//  WEB-03 no failed / 4xx-5xx requests       WEB-13 <html lang> + viewport meta
//  WEB-04 page title + meta description      WEB-14 tap targets ≥ 24px on mobile
//  WEB-05 exactly one <h1>                   WEB-15 visible links / buttons not covered by other elements
//  WEB-06 no horizontal page scroll          WEB-16 load time (DOMContentLoaded / load)
//  WEB-07 no content clipped off-screen      WEB-17 no text below 12px
//  WEB-08 images load and have alt           WEB-18 no positive tabindex; page has focusable controls
//  WEB-09 links valid (no #/empty; internal  WEB-19 signed-in pages redirect signed-out visitors
//         links match a route)               WEB-20 unknown route shows the 404 page
//  WEB-10 form fields have labels
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveAdminToken } from "./admin-auth.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "output");
mkdirSync(OUT, { recursive: true });
const arg = (name, def) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || "").split("=").slice(1).join("=") || def;
const APP = arg("app", "http://localhost:3000");
const CDP = arg("cdp", "http://127.0.0.1:9333");
const ROUTES_FILE = join(HERE, "..", "..", "src", "routes.js");
const ONLY = arg("only", "");
const WIDTHS = arg("widths", "1280,768,390").split(",").map(Number);
const adminToken = (await resolveAdminToken(arg("api", "https://st40k7zbg3.execute-api.ap-south-1.amazonaws.com/v1"))) || "";
if (!adminToken && (!ONLY || ONLY === "admin")) {
  console.error("usage: node page-audit.mjs --credentials-file=<admin-credentials.json> | --token-file=<admin-token.txt> (or --only=public)");
  process.exit(2);
}
const ids = JSON.parse(readFileSync(join(OUT, "audit-ids.json"), "utf8"));
// Member (website) login for the signed-in pages: JSON { "email", "password" } or { "accounts": [{ email, password }, …] }.
const memberFile = arg("member-credentials-file", process.env.MEMBER_CREDENTIALS_FILE || "");
const member = (() => {
  if (!memberFile) return null;
  const j = JSON.parse(readFileSync(memberFile, "utf8"));
  return j.accounts ? j.accounts[0] : j;
})();
if (ONLY === "member" && !member) {
  console.error("--only=member needs --member-credentials-file=<json>");
  process.exit(2);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── route list (from routes.js) → regexes for the internal-link check ──
const routeText = readFileSync(ROUTES_FILE, "utf8");
const routePaths = [...routeText.matchAll(/path:\s*"([^"]+)"/g)].map((m) => (m[1].startsWith("/") ? m[1] : "/" + m[1]));
const routeRegexes = [...new Set(routePaths)].map((p) => new RegExp("^" + p.replace(/\/$/, "").replace(/:[^/]+/g, "[^/]+") + "/?$"));
routeRegexes.push(/^\/?$/, /^\/dashboard\/?$/, /^\/login\/?$/);

const enc = encodeURIComponent;
const PUBLIC = [
  "/", "/home", "/blogs", `/blogview?id=${enc(ids.blog)}`, "/events", "/vets", "/daycare", "/places", "/pet-services", "/ngos", "/activists",
  "/adopt", "/marketplace", "/lost-found", `/lost-found/${enc(ids.report)}`, `/lost-found/${enc(ids.report)}/sighting`,
  `/lost-found/${enc(ids.report)}/sightings/${enc(ids.sighting)}`, "/lost-found/report", "/lost-found/match-requests", "/lost-found/match-room/x",
  "/privacy_policy", "/terms", "/privacy-policy", "/terms-and-conditions", "/delete-account", "/no_internet", "/login",
  // signed-in pages (expected: redirect when signed out)
  "/match-making", "/match-making/requests", "/notifications", "/notifications/open", "/profile", "/favourites", "/search?q=dog",
  "/adoption-requests", "/list-your-business", "/my-listings", "/provider-bookings", `/my-listings/catalog/${enc(ids.market)}`, "/community",
  "/my-pets", "/my-bookings", `/pet/${enc(ids.pet)}`, "/add-pet/capture", "/add-pet/name", "/add-pet/profile", "/booking-checkout", "/vet-booking-checkout",
  "/pet-insurance", `/pet-insurance/${enc(ids.pet)}`,
  "/this-page-does-not-exist",
];
// Signed-in website pages, audited signed in as a regular member (Firebase email/password through the login popup).
const MEMBER = [
  "/home", "/places", "/pet-services", "/marketplace", "/match-making", "/match-making/requests", "/notifications", "/notifications/open",
  "/profile", "/favourites", "/search?q=dog", "/adopt", "/adoption-requests", "/list-your-business", "/my-listings", "/provider-bookings",
  "/community", "/community?tab=reels", "/community?tab=mine", "/my-pets", "/my-bookings", `/pet/${enc(ids.pet)}`, "/add-pet/capture",
  "/lost-found", "/lost-found/report", "/lost-found/match-requests", "/activists", "/vets", "/daycare",
  "/pet-insurance", `/pet-insurance/${enc(ids.pet)}`, `/pet-insurance/${enc(ids.pet)}?step=insurance`,
];
const ADMIN = [
  "/dashboard", "/dashboard/portal_blogs", "/dashboard/portal_events", "/dashboard/all-vets", "/dashboard/all-creche", "/dashboard/all-serviceProviders",
  "/dashboard/all-ngo", "/dashboard/all-places", "/dashboard/places-review", "/dashboard/all-activists", "/dashboard/all-shops", "/dashboard/all-user",
  "/dashboard/BookingTable", "/dashboard/all-bookings", "/dashboard/community", "/dashboard/reports", "/dashboard/oversight", "/dashboard/broadcast",
  "/dashboard/support-view", "/dashboard/pet-services/queue", "/dashboard/pet-services/appointments", "/dashboard/pet-services/settings",
  "/dashboard/pet-services/registration", "/dashboard/pet-services/application",
  `/dashboard/DetailPage?type=vets&uid=${enc(ids.vet)}`, `/dashboard/DetailPage?type=creches&uid=${enc(ids.creche)}`,
  `/dashboard/DetailPage?type=ngo&uid=${enc(ids.ngo)}`, `/dashboard/DetailPage?type=serviceProviders&uid=${enc(ids.service)}`,
  `/dashboard/DetailPage?type=places&uid=${enc(ids.place)}`, `/dashboard/bookingDetail?type=${enc(ids.bookingType)}&uid=${enc(ids.bookingUid)}`,
  `/dashboard/manage_user?username=${enc(ids.user)}`, `/dashboard/EventsView?id=${enc(ids.event)}`, `/dashboard/BlogView?id=${enc(ids.blog)}`,
];

// ── CDP plumbing (reconnects to a fresh tab if the connection drops; every call times out) ──
let tab = null;
let ws = null;
let msgId = 0;
const pending = new Map();
let events = [];
const inflight = new Set();
let lastNet = Date.now();
const send = (method, params = {}, timeoutMs = 45000) => new Promise((res) => {
  if (!ws || ws.readyState !== 1) { res({ error: "socket closed" }); return; }
  msgId += 1;
  const myId = msgId;
  const timer = setTimeout(() => { pending.delete(myId); res({ error: "timeout " + method }); }, timeoutMs);
  pending.set(myId, (msg) => { clearTimeout(timer); res(msg); });
  ws.send(JSON.stringify({ id: myId, method, params }));
});
const onMessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id) { pending.get(msg.id)?.(msg); pending.delete(msg.id); return; }
  events.push(msg);
  if (msg.method === "Network.requestWillBeSent") { inflight.add(msg.params.requestId); lastNet = Date.now(); }
  if (msg.method === "Network.loadingFinished" || msg.method === "Network.loadingFailed") { inflight.delete(msg.params.requestId); lastNet = Date.now(); }
  if (msg.method === "Page.javascriptDialogOpening") { msgId += 1; ws.send(JSON.stringify({ id: msgId, method: "Page.handleJavaScriptDialog", params: { accept: true } })); events.push({ method: "dialog", params: { message: msg.params.message } }); }
};
const connect = async () => {
  if (tab) await fetch(`${CDP}/json/close/${tab.id}`).catch(() => {});
  tab = await (await fetch(`${CDP}/json/new?about:blank`, { method: "PUT" })).json();
  ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  ws.onmessage = onMessage;
  ws.onclose = () => { for (const [, cb] of pending) cb({ error: "socket closed" }); pending.clear(); };
  await send("Runtime.enable");
  await send("Page.enable");
  await send("Network.enable");
};
const keepAlive = setInterval(() => {}, 1000); // keep node alive while CDP calls are pending
const evalJs = async (expression, awaitPromise = false) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise }, 60000);
  if (r.error) return { __error: r.error };
  if (r.result?.exceptionDetails) return { __error: r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text };
  return r.result?.result?.value;
};
const waitIdle = async (min = 1800, idle = 1200, max = 10000) => {
  const start = Date.now();
  await sleep(min);
  while (Date.now() - start < max) {
    if (inflight.size === 0 && Date.now() - lastNet > idle) return;
    await sleep(200);
  }
};
await connect();

// Wipes every kind of storage for the app's origin at browser level (localStorage, IndexedDB where Firebase keeps its
// session, cookies, cache). Deleting Firebase's IndexedDB from inside the page is blocked while the app has it open.
const signOutEverything = async () => {
  await send("Page.navigate", { url: "about:blank" });
  await sleep(300);
  await send("Storage.clearDataForOrigin", { origin: new URL(APP).origin, storageTypes: "all" });
};

// mode: "guest" (signed out), "admin" (Cognito token in localStorage), "member" (Firebase login through the real popup).
const setAuth = async (mode) => {
  await signOutEverything();
  await send("Page.navigate", { url: APP + "/no_internet" });
  await sleep(2500);
  if (mode === "admin") {
    await evalJs(`localStorage.setItem("token","1"); localStorage.setItem("idToken", ${JSON.stringify(adminToken)}); localStorage.setItem("role","admin"); true`);
    return;
  }
  if (mode !== "member") return;
  const typeInto = async (selector, text) => {
    await evalJs(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el.focus(); el.select(); return true; })()`);
    await send("Input.insertText", { text });
  };
  let lastState = null;
  // Up to 3 attempts: a click can land while the dev server hot-reloads the page.
  for (let attempt = 1; attempt <= 3; attempt++) {
    await send("Page.navigate", { url: APP + "/home" });
    await waitIdle();
    let modal = false;
    for (let i = 0; i < 20 && !modal; i++) {
      await evalJs(`(() => { const b = [...document.querySelectorAll("header button")].find((x) => x.textContent.trim() === "Login"); b && b.click(); return true; })()`);
      await sleep(500);
      modal = await evalJs(`Boolean(document.querySelector('form.auth-form input[type="email"]'))`);
    }
    if (!modal) { lastState = "login popup never opened"; continue; }
    await typeInto('form.auth-form input[type="email"]', member.email);
    await typeInto('form.auth-form input[type="password"]', member.password);
    await evalJs(`(() => { document.querySelector('form.auth-form input[type="email"]').closest("form").requestSubmit(); return true; })()`);
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      const s = await evalJs(`({ error: document.querySelector(".error-message")?.textContent || "", user: localStorage.getItem("username") || "" })`);
      if (s && s.error) throw new Error("member login failed: " + s.error);
      if (s && s.user) return;
    }
    lastState = await evalJs(`({ path: location.pathname, loginButton: [...document.querySelectorAll("header button")].some((x) => x.textContent.trim() === "Login"), modal: Boolean(document.querySelector(".auth-tabs")) })`);
  }
  throw new Error("member login failed after 3 attempts: " + JSON.stringify(lastState));
};

// ── in-page audit ──
const PAGE_AUDIT = (routeSources, isMobile) => `(async () => {
  const routeRx = ${routeSources}.map((s) => new RegExp(s));
  const vw = document.documentElement.clientWidth, vh = innerHeight;
  const desc = (el) => { if (!el || !el.tagName) return String(el); const c = typeof el.className === "string" ? el.className.trim().split(/\\s+/).filter(Boolean).slice(0, 2).join(".") : ""; return el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (c ? "." + c : ""); };
  // checkVisibility also accounts for hidden / transparent ancestors (e.g. a closed menu with opacity 0).
  const visible = (el) => { if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false; const s = getComputedStyle(el); if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) === 0) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const CLIP_TOLERANCE = 8; // px — smaller overflows aren't visible
  const accName = (el) => (el.getAttribute("aria-label") || el.getAttribute("title") || (el.getAttribute("aria-labelledby") && document.getElementById(el.getAttribute("aria-labelledby"))?.textContent) || el.textContent || el.querySelector?.("img[alt]")?.getAttribute("alt") || el.value || "").trim();
  // scroll through once so lazy content renders
  for (let y = 0; y < document.body.scrollHeight && y < 20000; y += Math.round(vh * 0.8)) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); }
  scrollTo(0, 0); await new Promise((r) => setTimeout(r, 300));
  const all = [...document.querySelectorAll("body *")];
  const res = {};
  res.title = document.title; res.metaDescription = Boolean(document.querySelector('meta[name="description"]')?.content);
  res.h1 = [...document.querySelectorAll("h1")].filter(visible).length;
  res.lang = document.documentElement.lang || ""; res.viewportMeta = Boolean(document.querySelector('meta[name="viewport"]'));
  res.pageScrollWidth = document.documentElement.scrollWidth; res.viewport = vw;
  // WEB-07 clipped content: outermost visible content boxes past the viewport edge, not inside a horizontal scroller
  const clipped = [];
  for (const el of all) {
    if (el.closest("svg") || el.getAttribute("aria-hidden") === "true" || !visible(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.right <= vw + CLIP_TOLERANCE && r.left >= -CLIP_TOLERANCE) continue;
    if (Number(getComputedStyle(el).zIndex) < 0) continue; // decorative backgrounds placed behind content
    const hasContent = /^(IMG|BUTTON|A|INPUT|SELECT|TEXTAREA|VIDEO)$/.test(el.tagName) || [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!hasContent) continue;
    let a = el.parentElement, inScroller = false, fixedLayer = false;
    while (a && a !== document.body) {
      const s = getComputedStyle(a);
      if (/(auto|scroll)/.test(s.overflowX) && a.scrollWidth > a.clientWidth) { inScroller = true; break; }
      if (s.position === "fixed" && (a.getBoundingClientRect().right < 0 || a.getBoundingClientRect().left > vw || /translate/.test(s.transform))) { fixedLayer = true; break; }
      a = a.parentElement;
    }
    const sMe = getComputedStyle(el);
    if (inScroller || fixedLayer || sMe.position === "fixed") continue;
    if (/slick|carousel|swiper|res-navbar|drop-down|menu/i.test((el.closest("[class*=slick],[class*=carousel],[class*=swiper],.res-navbar,.drop-down,[class*=menu]") || {}).className || "")) continue;
    if (clipped.some((c) => c.node.contains(el))) continue;
    clipped.push({ node: el, el: desc(el), left: Math.round(r.left), right: Math.round(r.right), text: (el.innerText || el.alt || "").trim().slice(0, 40) });
  }
  res.clipped = clipped.slice(0, 8).map(({ node, ...rest }) => rest);
  // WEB-08 images
  const imgs = [...document.images];
  res.brokenImages = imgs.filter((i) => i.complete && i.naturalWidth === 0 && i.src && !i.src.startsWith("data:")).map((i) => i.src.slice(0, 120)).slice(0, 8);
  res.imagesNoAlt = imgs.filter((i) => !i.hasAttribute("alt")).map((i) => (i.src || "").slice(0, 80)).slice(0, 8);
  // WEB-09 links
  const badLinks = [], unknownRoutes = [];
  for (const a of document.querySelectorAll("a")) {
    const raw = a.getAttribute("href");
    if (raw === null) { if (visible(a)) badLinks.push("(no href) " + accName(a).slice(0, 30)); continue; }
    if (raw === "" || raw === "#" || raw.startsWith("javascript:")) { badLinks.push(raw + " " + accName(a).slice(0, 30)); continue; }
    let u; try { u = new URL(raw, location.href); } catch { badLinks.push("bad:" + raw); continue; }
    if (u.origin !== location.origin) continue;
    if (!routeRx.some((rx) => rx.test(u.pathname))) unknownRoutes.push(raw + " → " + u.pathname);
  }
  res.badLinks = [...new Set(badLinks)].slice(0, 10); res.unknownRouteLinks = [...new Set(unknownRoutes)].slice(0, 10);
  // WEB-10 form labels
  const unlabeled = [];
  for (const f of document.querySelectorAll("input, select, textarea")) {
    if (f.type === "hidden" || !visible(f)) continue;
    const labelled = f.getAttribute("aria-label") || f.getAttribute("aria-labelledby") || f.getAttribute("title") || (f.id && document.querySelector('label[for="' + CSS.escape(f.id) + '"]')) || f.closest("label");
    if (!labelled) unlabeled.push(desc(f) + (f.placeholder ? ' "' + f.placeholder.slice(0, 25) + '"' : ""));
  }
  res.unlabeledFields = unlabeled.slice(0, 10); res.unlabeledFieldCount = unlabeled.length;
  // WEB-11 accessible names
  res.unnamedControls = [...document.querySelectorAll("button, a[href], [role=button]")].filter((b) => visible(b) && !accName(b)).map(desc).slice(0, 10);
  // WEB-12 duplicate ids
  const idCount = {}; document.querySelectorAll("[id]").forEach((e) => { idCount[e.id] = (idCount[e.id] || 0) + 1; });
  res.duplicateIds = Object.entries(idCount).filter(([, n]) => n > 1).map(([k, n]) => k + "×" + n).slice(0, 10);
  // WEB-14 tap targets (mobile)
  res.smallTargets = ${isMobile} ? [...document.querySelectorAll("button, a[href], input:not([type=hidden]), select, [role=button]")].filter((b) => { if (!visible(b)) return false; const r = b.getBoundingClientRect(); return (r.width < 24 || r.height < 24) && !(b.tagName === "A" && getComputedStyle(b).display === "inline"); }).map((b) => desc(b) + " " + accName(b).slice(0, 20)).slice(0, 10) : [];
  // WEB-15 covered controls (first screen)
  const covered = [];
  for (const b of document.querySelectorAll("button, a[href], input:not([type=hidden]), select")) {
    if (!visible(b)) continue;
    const r = b.getBoundingClientRect();
    if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) continue;
    const x = Math.min(Math.max(r.left + r.width / 2, 1), vw - 1), y = Math.min(Math.max(r.top + r.height / 2, 1), vh - 1);
    const hit = document.elementFromPoint(x, y);
    if (hit && hit !== b && !b.contains(hit) && !hit.contains(b) && !(b.labels && [...b.labels].includes(hit))) covered.push(desc(b) + " " + accName(b).slice(0, 20) + " ⟵ " + desc(hit));
  }
  res.coveredControls = covered.slice(0, 8);
  // WEB-16 timing
  const nav = performance.getEntriesByType("navigation")[0];
  res.domContentLoadedMs = nav ? Math.round(nav.domContentLoadedEventEnd) : null; res.loadMs = nav ? Math.round(nav.loadEventEnd) : null;
  // WEB-17 tiny text
  const tiny = new Set();
  for (const el of all) { if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue; if (!visible(el)) continue; const fs = parseFloat(getComputedStyle(el).fontSize); if (fs < 12) tiny.add(desc(el) + " " + fs + "px"); }
  res.tinyText = [...tiny].slice(0, 8);
  // WEB-18 keyboard
  res.positiveTabindex = [...document.querySelectorAll("[tabindex]")].filter((e) => Number(e.getAttribute("tabindex")) > 0).map(desc).slice(0, 5);
  res.focusable = [...document.querySelectorAll("a[href], button:not([disabled]), input:not([type=hidden]), select, textarea, [tabindex]")].filter(visible).length;
  res.is404 = /page not found|404/i.test(document.body.innerText.slice(0, 2000));
  res.textLength = document.body.innerText.trim().length;
  return res;
})()`;

const API_HOST = "execute-api";
const routeSources = JSON.stringify(routeRegexes.map((r) => r.source));
// --resume: keep earlier clean results and only audit the page/width pairs that are missing or errored.
// A --paths re-check writes its own file so it never replaces the results of a full run.
const RESULTS_FILE = join(OUT, `page-audit-results${ONLY ? "-" + ONLY : ""}${process.argv.some((a) => a.startsWith("--paths=")) ? "-recheck" : ""}.json`);
let results = [];
if (process.argv.includes("--resume")) {
  try {
    results = JSON.parse(readFileSync(RESULTS_FILE, "utf8")).filter((r) => r.audit && !r.audit.__error && typeof r.finalPath === "string");
    console.log("resuming with", results.length, "clean results");
  } catch { results = []; }
}
const done = new Set(results.map((r) => `${r.group}|${r.path}|${r.width}`));
// --paths=/a,/b re-checks only routes whose path (without query) is in the list.
const PATHS = arg("paths", "").split(",").map((p) => p.trim()).filter(Boolean);
const runGroup = async (group, allPaths, mode) => {
  const paths = PATHS.length ? allPaths.filter((p) => PATHS.includes(p.split("?")[0])) : allPaths;
  if (!paths.length) return;
  await setAuth(mode);
  for (const path of paths) {
    for (const width of WIDTHS) {
      if (done.has(`${group}|${path}|${width}`)) continue;
      if (!ws || ws.readyState !== 1) { console.log("  (reconnecting)"); await connect(); await setAuth(mode); }
      const mobile = width < 700;
      await send("Emulation.setDeviceMetricsOverride", { width, height: mobile ? 844 : 900, deviceScaleFactor: 1, mobile });
      events = [];
      inflight.clear();
      await send("Page.navigate", { url: APP + path });
      await waitIdle();
      const finalPath = await evalJs("location.pathname + location.search");
      const audit = await evalJs(PAGE_AUDIT(routeSources, mobile), true);
      const exceptions = events.filter((e) => e.method === "Runtime.exceptionThrown").map((e) => (e.params.exceptionDetails?.exception?.description || e.params.exceptionDetails?.text || "").split("\n")[0].slice(0, 160));
      const consoleErrors = events.filter((e) => e.method === "Runtime.consoleAPICalled" && e.params.type === "error").map((e) => e.params.args.map((a) => a.value ?? a.description ?? "").join(" ").replace(/\s+/g, " ").slice(0, 160));
      const responses = events.filter((e) => e.method === "Network.responseReceived" && e.params.response.status >= 400).map((e) => ({ status: e.params.response.status, url: e.params.response.url }));
      const failed = events.filter((e) => e.method === "Network.loadingFailed" && !/ERR_ABORTED/.test(e.params.errorText)).map((e) => e.params.errorText);
      const dialogs = events.filter((e) => e.method === "dialog").map((e) => String(e.params.message).slice(0, 100));
      const r = { group, path, width, finalPath, exceptions: [...new Set(exceptions)], consoleErrors: [...new Set(consoleErrors)].slice(0, 6),
        httpErrors: responses.map((x) => `${x.status} ${x.url.includes(API_HOST) ? "API " + new URL(x.url).pathname : x.url.slice(0, 100)}`).slice(0, 8), failedRequests: [...new Set(failed)].slice(0, 5), dialogs, audit };
      results.push(r);
      const issues = [r.exceptions.length && "exc", r.consoleErrors.length && "console", (audit?.clipped || []).length && "clipped", audit?.pageScrollWidth > audit?.viewport && "hscroll"].filter(Boolean);
      console.log(`${group} ${width} ${path} → ${finalPath}${issues.length ? "  [" + issues.join(",") + "]" : ""}`);
      writeFileSync(RESULTS_FILE, JSON.stringify(results, null, 1));
    }
  }
};
// --only=public | admin | member; without --only: public + admin, plus member when member credentials are given.
if (!ONLY || ONLY === "public") await runGroup("public", PUBLIC, "guest");
if (!ONLY || ONLY === "admin") await runGroup("admin", ADMIN, "admin");
if ((!ONLY && member) || ONLY === "member") await runGroup("member", MEMBER, "member");
await evalJs("localStorage.clear(); true");
await fetch(`${CDP}/json/close/${tab.id}`).catch(() => {});
clearInterval(keepAlive);
console.log("done:", results.length, "page loads");
process.exit(0);
