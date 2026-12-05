#!/usr/bin/env node
// Builds milo-web against the DEV API and publishes it on the QA server's nginx (http://129.225.124.156/).
//
//   node scripts/deploy-qa/deploy-qa.mjs --key <path-to-ssh-key> [--skip-build]
//
// (or set QA_SSH_KEY instead of --key). Steps:
//   1. `react-scripts build` with REACT_APP_API_BASE_URL = the dev API (a plain production build would call PROD).
//   2. Pack build/ into a .tar.gz, upload it, unpack into a fresh folder next to the live one and swap folders, so
//      visitors never see a half-copied site. The previous release is kept as web.prev for rollback.
//   3. Fix modes (Windows tar carries 777/666) and check that the site and a deep link answer 200.
//
// The nginx site that serves /home/ubuntu/milo/data/web is versioned in
// milo-base/milo-test/deployment-docs/servers/qa/nginx/sites-available/milo-zeals.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const QA_HOST = "ubuntu@129.225.124.156";
const QA_URL = "http://129.225.124.156";
const REMOTE_DIR = "/home/ubuntu/milo/data";
const DEV_API_BASE = "https://st40k7zbg3.execute-api.ap-south-1.amazonaws.com/v1";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
const argValue = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const fail = (message) => {
  console.error(`deploy-qa: ${message}`);
  process.exit(1);
};

const run = (command, commandArgs, options = {}) => {
  const result = spawnSync(command, commandArgs, { stdio: "inherit", cwd: repoRoot, ...options });
  if (result.error) fail(`${command}: ${result.error.message}`);
  if (result.status !== 0) fail(`${command} exited with ${result.status}`);
};

const sshKey = argValue("--key") || process.env.QA_SSH_KEY;
if (!sshKey || !fs.existsSync(sshKey)) fail("pass the QA ssh key with --key <path> (or set QA_SSH_KEY).");

// 1. Build against the dev API.
if (!args.includes("--skip-build")) {
  console.log(`deploy-qa: building with API ${DEV_API_BASE}`);
  run(process.platform === "win32" ? "npx.cmd" : "npx", ["react-scripts", "build"], {
    shell: process.platform === "win32",
    env: { ...process.env, REACT_APP_API_BASE_URL: DEV_API_BASE, GENERATE_SOURCEMAP: "false" },
  });
}
const buildDir = path.join(repoRoot, "build");
if (!fs.existsSync(path.join(buildDir, "index.html"))) fail("build/index.html is missing; run without --skip-build.");
const bundle = fs.readdirSync(path.join(buildDir, "static", "js")).filter((f) => f.endsWith(".js"))
  .map((f) => fs.readFileSync(path.join(buildDir, "static", "js", f), "utf8")).join("\n");
if (!bundle.includes(DEV_API_BASE)) fail("the build does not use the dev API; refusing to deploy it to QA.");

// 2. Pack, upload, unpack beside the live folder, swap.
const archive = path.join(os.tmpdir(), "milo-web-qa.tar.gz");
run("tar", ["-czf", archive, "-C", buildDir, "."]);
const ssh = ["-i", sshKey, "-o", "StrictHostKeyChecking=accept-new"];
run("scp", [...ssh, archive, `${QA_HOST}:/tmp/milo-web-qa.tar.gz`]);
const remote = [
  "set -e",
  `cd ${REMOTE_DIR}`,
  "rm -rf web.new && mkdir web.new",
  "tar -xzf /tmp/milo-web-qa.tar.gz -C web.new && rm /tmp/milo-web-qa.tar.gz",
  "find web.new -type d -exec chmod 755 {} + && find web.new -type f -exec chmod 644 {} +",
  "rm -rf web.prev",
  "if [ -d web ]; then mv web web.prev; fi",
  "mv web.new web",
  "echo deploy-qa: live files $(find web -type f | wc -l)",
].join(" && ");
run("ssh", [...ssh, QA_HOST, remote]);
fs.rmSync(archive, { force: true });

// 3. Smoke check: the home page and a deep link (served by the index.html fallback) both answer 200.
for (const url of [`${QA_URL}/`, `${QA_URL}/pet-insurance`]) {
  const res = await fetch(url);
  const html = await res.text();
  if (res.status !== 200 || !html.includes('<div id="root">')) fail(`${url} answered ${res.status}`);
  console.log(`deploy-qa: ${url} → ${res.status}`);
}
console.log(`deploy-qa: done. Rollback: ssh in and run  cd ${REMOTE_DIR} && mv web web.bad && mv web.prev web`);
