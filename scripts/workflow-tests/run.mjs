#!/usr/bin/env node
// Workflow tests (TEST_PLAN §4 catalogue / §5 journeys) against the API — re-run after every deploy.
//
//   node scripts/workflow-tests/run.mjs --credentials-file=<admin.json> --qa-accounts-file=<qa.json> [--only=booking,matching] [--api=<base>]
//
//   --credentials-file   { "username", "password" } of a Cognito admin (also acts as the Provider)  [or --token-file]
//   --qa-accounts-file   { "accounts": [ {email,password} (QA 1 = Owner A), {email,password} (QA 2 = Owner B) ] }
//                        Firebase email/password accounts; the web's Firebase key is read from the app's .env files.
//   --api                API base (default: dev). Production is refused — the flows create and delete data.
//
// Keep both credential files outside the repo. Tokens/passwords are never printed or written.
// Output: PASS / FAIL / SKIP / INFO per catalogue ID, and output/workflow-results.{json,md}. Exit code 1 on any FAIL.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { FLOWS } from "./flows.mjs";
import { DEV_API, PROD_API_MARKERS, arg, createContext, first, signInPersonas } from "./lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const APP_ROOT = resolve(HERE, "../..");
const OUT = join(HERE, "output");
const api = (arg("api") || DEV_API).replace(/\/+$/, "");
const only = arg("only").split(",").filter(Boolean);

if (PROD_API_MARKERS.some((m) => api.includes(m))) {
  console.error("Refusing to run against production: these flows create and delete data.");
  process.exit(2);
}
const unknown = only.filter((n) => !FLOWS.some(([name]) => name === n));
if (unknown.length) {
  console.error(`Unknown flow(s): ${unknown.join(", ")}. Available: ${FLOWS.map(([n]) => n).join(", ")}`);
  process.exit(2);
}

const started = Date.now();
const { tokens, problems, signInAgain } = await signInPersonas({ api, appRoot: APP_ROOT, qaAccountsFile: arg("qa-accounts-file") || process.env.QA_ACCOUNTS_FILE });
problems.forEach((p) => console.log(`! ${p}`));
const ctx = createContext({ api, tokens });
ctx.signInAgain = signInAgain;
ctx.roles = {};
for (const who of Object.keys(tokens)) {
  if (!tokens[who]) continue;
  const user = first((await ctx.call(who, "GET", "/loggedInUser")).body);
  ctx.me[who] = user?.userName || null;
  ctx.roles[who] = String(user?.customRole || "") === "admin";
}
console.log(`API ${api}\npersonas: ${["admin", "ownerA", "ownerB"].map((w) => `${w}=${ctx.me[w] ? "signed in" : "missing"}`).join(" | ")}  tag=${ctx.TAG}`);

for (const [name, fn] of FLOWS) {
  if (only.length && !only.includes(name)) continue;
  ctx.setFlow(name);
  console.log(`\n== ${name} ==`);
  try {
    await fn(ctx);
  } catch (err) {
    ctx.check("—", `${name} crashed`, false, err.stack?.split("\n").slice(0, 2).join(" ") || String(err));
  }
}

const count = (s) => ctx.results.filter((r) => r.status === s).length;
const summary = { api, tag: ctx.TAG, startedAt: new Date(started).toISOString(), seconds: Math.round((Date.now() - started) / 1000), pass: count("PASS"), fail: count("FAIL"), skip: count("SKIP"), info: count("INFO"), problems };
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "workflow-results.json"), JSON.stringify({ summary, results: ctx.results }, null, 2));
const md = [
  `# Workflow test results`,
  ``,
  `${summary.startedAt} · ${api} · ${summary.seconds}s — **${summary.pass} passed, ${summary.fail} failed, ${summary.skip} skipped**, ${summary.info} notes`,
  ...(problems.length ? ["", ...problems.map((p) => `- ⚠ ${p}`)] : []),
  ``,
  `| Flow | ID | Check | Result | Detail |`,
  `|---|---|---|---|---|`,
  ...ctx.results.map((r) => `| ${r.flow} | ${r.id} | ${r.name.replace(/\|/g, "\\|")} | ${r.status} | ${r.detail.replace(/\|/g, "\\|")} |`),
].join("\n");
writeFileSync(join(OUT, "workflow-results.md"), md + "\n");

console.log(`\n${summary.pass} passed, ${summary.fail} failed, ${summary.skip} skipped, ${summary.info} notes (${summary.seconds}s)`);
for (const r of ctx.results.filter((x) => x.status === "FAIL")) console.log(`  FAIL [${r.flow}] ${r.id} ${r.name} — ${r.detail}`);
console.log(`report: ${join(OUT, "workflow-results.md")}`);
process.exit(summary.fail ? 1 : 0);
