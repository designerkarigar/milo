#!/usr/bin/env node
// Converts SVGs that wrap photos (embedded PNG/JPEG) into WebP with transparency, rendered by headless Chrome over
// the DevTools protocol — no image library needed.
//
//   node scripts/assets/svg-to-webp.mjs --cdp=9333 [--scale=1.5] [--quality=0.82] <file.svg> [...]
//
// Writes <file>.webp next to each SVG and prints old → new size. Needs a Chrome started with
// --remote-debugging-port=<cdp> (the page-audit Chrome works).
import { readFileSync, writeFileSync } from "node:fs";

const arg = (name, fallback) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || "").split("=")[1] || fallback;
const CDP = `http://127.0.0.1:${arg("cdp", "9333")}`;
const SCALE = Number(arg("scale", "1.5"));
const QUALITY = Number(arg("quality", "0.82"));
const files = process.argv.slice(2).filter((a) => !a.startsWith("--"));
if (!files.length) {
  console.error("usage: node scripts/assets/svg-to-webp.mjs --cdp=9333 [--scale=1.5] [--quality=0.82] <file.svg> [...]");
  process.exit(2);
}

const tab = await (await fetch(`${CDP}/json/new?about:blank`, { method: "PUT" })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id) { pending.get(msg.id)?.(msg); pending.delete(msg.id); }
};
const send = (method, params = {}) => new Promise((res) => { id += 1; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || "evaluate failed");
  return r.result?.result?.value;
};

try {
  for (const file of files) {
    const svg = readFileSync(file);
    const out = file.replace(/\.svg$/i, ".webp");
    const result = await ev(`(async () => {
      const img = new Image();
      img.src = "data:image/svg+xml;base64,${svg.toString("base64")}";
      await img.decode();
      const w = Math.round(img.naturalWidth * ${SCALE}), h = Math.round(img.naturalHeight * ${SCALE});
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      canvas.getContext("2d").drawImage(img, 0, 0, w, h);
      return { w, h, data: canvas.toDataURL("image/webp", ${QUALITY}) };
    })()`);
    if (!result?.data?.startsWith("data:image/webp")) throw new Error(`${file}: the browser did not produce WebP`);
    const bytes = Buffer.from(result.data.split(",")[1], "base64");
    writeFileSync(out, bytes);
    console.log(`${file}: ${(svg.length / 1024).toFixed(0)} KB → ${out} ${(bytes.length / 1024).toFixed(0)} KB (${result.w}×${result.h})`);
  }
} finally {
  await fetch(`${CDP}/json/close/${tab.id}`).catch(() => {});
  ws.close();
}
