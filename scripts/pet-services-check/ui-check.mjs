// Renders every pet-services dashboard page in headless Chrome against a RUNNING milo-web (npm start → dev API) as an
// admin, and fails on missing content, page exceptions or console errors. Read-only (opens dialogs, never submits).
//
//   node scripts/pet-services-check/ui-check.mjs --credentials-file=<json> [--app=http://localhost:3000]
//        [--api=<base /v1>] [--chrome=<path to chrome.exe>] [--port=9335] [--out=scripts/pet-services-check/output]
//
// Exit code 0 = all passed, 1 = a check failed, 2 = setup problem. Screenshots go to --out.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolveAdminToken } from "../page-audit/admin-auth.mjs";

const arg = (name, fallback) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || `=${fallback ?? ""}`).split("=").slice(1).join("=");
const APP = arg("app", "http://localhost:3000").replace(/\/+$/, "");
const API = arg("api", "https://st40k7zbg3.execute-api.ap-south-1.amazonaws.com/v1").replace(/\/+$/, "");
const CHROME = arg("chrome", process.platform === "win32" ? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" : "google-chrome");
const PORT = Number(arg("port", "9335"));
const OUT = arg("out", "scripts/pet-services-check/output");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
try {
  if (!(await fetch(APP)).ok) throw new Error();
} catch {
  console.error(`milo-web is not running at ${APP} (start it with npm start).`);
  process.exit(2);
}

// Records to open, discovered through the API (the same ones the pages will load).
const api = async (action, query) => ((await (await fetch(`${API}/petServices/${action}?${new URLSearchParams(query)}`, { headers: { token } })).json()).response || {}).record;
const reg = ((await api("listPetRegistrations", { pageNo: 0, pageSize: 1 })) || [])[0];
const app = ((await api("listInsuranceApplications", { pageNo: 0, pageSize: 1 })) || [])[0];

mkdirSync(OUT, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), "pet-services-ui-"));
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "--no-first-run", "--disable-gpu", "about:blank"], { stdio: "ignore" });
const cleanup = () => {
  chrome.kill();
  setTimeout(() => rmSync(profile, { recursive: true, force: true }), 1000);
};

let target;
for (let i = 0; i < 30 && !target; i++) {
  await sleep(500);
  target = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" }).then((r) => r.json()).catch(() => null);
}
if (!target) {
  console.error(`Chrome did not start (${CHROME}).`);
  cleanup();
  process.exit(2);
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
const events = [];
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  } else if (msg.method) events.push(msg);
};
const send = (method, params = {}) => new Promise((res) => { id += 1; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result?.result?.value;
const text = () => evaluate("(document.getElementById('root')||{}).innerText||''");

await send("Runtime.enable");
await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: `${APP}/login` });
await sleep(4000);
await evaluate(`(() => { localStorage.setItem("token","1"); localStorage.setItem("idToken", ${JSON.stringify(token)}); localStorage.setItem("role","admin"); return true; })()`);

const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
};
const IGNORED_CONSOLE = /Download the React DevTools|findDOMNode|defaultProps|React Router Future Flag/i;

const visit = async (path, expected) => {
  const before = events.length;
  await send("Page.navigate", { url: APP + path });
  let body = "";
  for (let i = 0; i < 60; i++) {
    await sleep(500);
    body = await text();
    if (expected.every((e) => body.includes(e))) break;
  }
  await sleep(1000);
  body = await text();
  const shot = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(OUT, `ui${path.replace(/[^a-z0-9]+/gi, "_").slice(0, 80)}.png`), Buffer.from(shot.result.data, "base64"));
  const fresh = events.slice(before);
  const exceptions = fresh.filter((e) => e.method === "Runtime.exceptionThrown").map((e) => e.params.exceptionDetails?.exception?.description || e.params.exceptionDetails?.text);
  const errors = fresh
    .filter((e) => e.method === "Runtime.consoleAPICalled" && e.params.type === "error")
    .map((e) => e.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 200))
    .filter((t) => !IGNORED_CONSOLE.test(t));
  const missing = expected.filter((e) => !body.includes(e));
  check(path, !missing.length && !exceptions.length && !errors.length, missing.length ? `missing: ${missing.join(" | ")}` : exceptions[0] || errors[0] || "");
};
const clickButton = (label) => evaluate(`(() => { const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === ${JSON.stringify(label)}); if (b) b.click(); return !!b; })()`);
const modalText = () => evaluate(`(document.querySelector(".modal.show")||{}).innerText||""`);

try {
  await visit("/dashboard/pet-services/queue", ["Work queue", "Registration certificates", "Unassigned", "Mine", "Pet services setup", "Appointments desk"]);
  await visit("/dashboard/pet-services/queue?tab=applications", ["Any status (not drafts)"]);
  if (reg) await visit(`/dashboard/pet-services/registration?uid=${encodeURIComponent(reg.uid)}`, ["Registration certificate ·", "Certificate", "Documents", "History"]);
  else console.log("SKIP registration page — no registrations");
  if (app) await visit(`/dashboard/pet-services/application?uid=${encodeURIComponent(app.uid)}`, ["Insurance application ·", "Application", "Documents", "History"]);
  else console.log("SKIP application page — no applications");
  await visit("/dashboard/pet-services/appointments", ["Appointments desk", "Center", "From", "To"]);
  await visit("/dashboard/pet-services/settings?tab=documents", ["Pet services setup", "Readiness", "New document type"]);
  await visit("/dashboard/pet-services/settings?tab=requirements", ["Save list"]);
  await visit("/dashboard/pet-services/settings?tab=types", ["New appointment type"]);
  await visit("/dashboard/pet-services/settings?tab=centers", ["New center"]);

  // Dialogs open with their fields (nothing is submitted).
  await visit("/dashboard/pet-services/settings?tab=documents", ["New document type"]);
  await clickButton("New document type");
  await sleep(800);
  const typeDialog = await modalText();
  check("new document type dialog has code and file types", typeDialog.includes("Code") && typeDialog.includes("Allowed file types"));
  await visit("/dashboard/pet-services/settings?tab=centers", ["New center"]);
  await clickButton("New center");
  await sleep(800);
  const centerDialog = await modalText();
  check("new center dialog has hours and location", centerDialog.includes("Opening hours") && centerDialog.includes("Latitude"));
  // Existing admin pages still render under the dashboard role check.
  await visit("/dashboard", ["Overview"]);
  await visit("/dashboard/reports", ["Reported users"]);
} finally {
  ws.close();
  cleanup();
}

const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed (screenshots in ${OUT})`);
process.exit(failed ? 1 : 0);
