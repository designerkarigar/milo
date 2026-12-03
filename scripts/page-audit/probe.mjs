// Debug helper: open admin pages at a given width and print size / style facts for a CSS selector.
//   node scripts/page-audit/probe.mjs --credentials-file=<admin-credentials.json> --paths=/dashboard/all-vets --selector="input" [--width=390]
// Uses the same Chrome (CDP) and admin token handling as page-audit.mjs; the token is never printed.
import { resolveAdminToken } from "./admin-auth.mjs";

const arg = (name, def) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || "").split("=").slice(1).join("=") || def;
const APP = arg("app", "http://localhost:3000");
const CDP = arg("cdp", "http://127.0.0.1:9333");
const API = arg("api", "https://st40k7zbg3.execute-api.ap-south-1.amazonaws.com/v1");
const width = Number(arg("width", "390"));
const selector = arg("selector", "input, button");
const paths = arg("paths", "/dashboard").split(",");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const token = await resolveAdminToken(API);
const tab = await (await fetch(`${CDP}/json/new?about:blank`, { method: "PUT" })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id) { pending.get(msg.id)?.(msg); pending.delete(msg.id); } };
const send = (method, params = {}) => new Promise((resolve) => { id += 1; pending.set(id, resolve); ws.send(JSON.stringify({ id, method, params })); });
const evalJs = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result?.result?.value;

await send("Emulation.setDeviceMetricsOverride", { width, height: width < 500 ? 844 : 900, deviceScaleFactor: 1, mobile: width < 500 });
await send("Page.navigate", { url: APP + "/no_internet" });
await sleep(2500);
if (token) await evalJs(`localStorage.setItem("token","1"); localStorage.setItem("idToken", ${JSON.stringify(token)}); localStorage.setItem("role","admin"); true`);
for (const path of paths) {
  await send("Page.navigate", { url: APP + path });
  await sleep(6000);
  const facts = await evalJs(`[...document.querySelectorAll(${JSON.stringify(selector)})].slice(0, 6).map((el) => {
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    return { el: el.tagName.toLowerCase() + "." + [...el.classList].join("."), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10,
      minH: cs.minHeight, height: cs.height, label: el.getAttribute("aria-label") || "", parentH: Math.round(el.parentElement.getBoundingClientRect().height) };
  })`);
  console.log(path, JSON.stringify(facts, null, 1));
}
await fetch(`${CDP}/json/close/${tab.id}`).catch(() => {});
process.exit(0);
