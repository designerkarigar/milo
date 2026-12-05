// Shared plumbing for the workflow tests: personas (sign-in), HTTP, result bookkeeping.
// Tokens and passwords are kept in memory only and never printed or written.
import { readFileSync } from "node:fs";
import { resolveAdminToken } from "../page-audit/admin-auth.mjs";

export const DEV_API = "https://st40k7zbg3.execute-api.ap-south-1.amazonaws.com/v1";
/** These tests create and delete data — never point them at production. */
export const PROD_API_MARKERS = ["snck1wl3pb"];

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const arg = (name) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || "").split("=").slice(1).join("=");
export const rows = (b) => (Array.isArray(b?.record) ? b.record : b?.record ? [b.record] : []);
export const first = (b) => rows(b)[0] || null;
export const q = (o) => "?" + new URLSearchParams(o).toString();
export const enc = encodeURIComponent;

/** Calendar date `offsetDays` from today in Asia/Kolkata, as the booking API expects (dd/mm/yyyy). */
export const ddmmyyyy = (offsetDays) => {
  const d = new Date(Date.now() + 5.5 * 3600e3 + offsetDays * 86400e3);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
};

const ENV_FILES = [".env", ".env.local", ".env.development", ".env.development.local"];

/** Firebase web API key from the app's env files (same key the web app signs in with). */
export const firebaseApiKey = (appRoot) => {
  for (const f of ENV_FILES) {
    try {
      const m = readFileSync(`${appRoot}/${f}`, "utf8").match(/REACT_APP_FIREBASE_API_KEY\s*=\s*"?([^"\r\n]+)/);
      if (m) return m[1].trim();
    } catch {
      /* next file */
    }
  }
  return null;
};

/** Firebase email/password sign-in → ID token (accepted by the API in the `token` header). */
const firebaseSignIn = async (apiKey, { email, password }) => {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.idToken) throw new Error(`Firebase sign-in failed for QA account (${j.error?.message || r.status})`);
  return j.idToken;
};

/**
 * Personas: admin (Cognito; also acts as the Provider — owns the throwaway listings), ownerA (QA 1), ownerB (QA 2).
 * Missing credentials leave that persona null; flows that need it are skipped.
 */
export const signInPersonas = async ({ api, appRoot, qaAccountsFile }) => {
  const tokens = { admin: null, ownerA: null, ownerB: null };
  const problems = [];
  const qaAccounts = {};
  try {
    tokens.admin = await resolveAdminToken(api);
  } catch (err) {
    problems.push(`admin: ${err.message}`);
  }
  if (qaAccountsFile) {
    const apiKey = firebaseApiKey(appRoot);
    if (!apiKey) problems.push("QA accounts: REACT_APP_FIREBASE_API_KEY not found in the app's env files");
    else {
      const accounts = JSON.parse(readFileSync(qaAccountsFile, "utf8")).accounts || [];
      for (const [who, acct] of [["ownerA", accounts[0]], ["ownerB", accounts[1]]]) {
        if (!acct) { problems.push(`${who}: no account in the QA accounts file`); continue; }
        qaAccounts[who] = { apiKey, acct };
        try { tokens[who] = await firebaseSignIn(apiKey, acct); } catch (err) { problems.push(`${who}: ${err.message}`); }
      }
    }
  } else problems.push("QA accounts: pass --qa-accounts-file=<json { accounts: [{email,password},{email,password}] }>");
  /**
   * Signs a QA persona in again (a NEW sign-in, new auth_time) and swaps in the new token.
   * Resolves { ok: true } or { ok: false, error } with Firebase's error code (e.g. USER_DISABLED). Never prints secrets.
   */
  const signInAgain = async (who) => {
    const entry = qaAccounts[who];
    if (!entry) return { ok: false, error: "no QA account" };
    try {
      tokens[who] = await firebaseSignIn(entry.apiKey, entry.acct);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  };
  return { tokens, problems, signInAgain };
};

/** Test context handed to every flow. */
export const createContext = ({ api, tokens }) => {
  const results = [];
  let flow = "";
  const record = (status, id, name, detail) => {
    results.push({ flow, id, name, status, detail: String(detail ?? "").slice(0, 300) });
    console.log(`  ${status.padEnd(4)}  ${id.padEnd(5)} ${name}${detail ? "  — " + String(detail).slice(0, 160) : ""}`);
  };
  const ctx = {
    api,
    tokens,
    me: {},
    TAG: `wf-${Date.now()}`,
    results,
    setFlow: (name) => { flow = name; },
    has: (...who) => who.every((w) => Boolean(tokens[w] && ctx.me[w])),
    check: (id, name, ok, detail = "") => { record(ok ? "PASS" : "FAIL", id, name, ok ? "" : detail); return Boolean(ok); },
    info: (id, name, detail = "") => record("INFO", id, name, detail),
    skip: (id, name, why) => record("SKIP", id, name, why),
    /** Cleanup step: failures are logged, never thrown, so later cleanup still runs. */
    safe: async (label, fn) => {
      try {
        const r = await fn();
        // "No record found" = already removed by the flow itself.
        if (r?.body?.status === "error" && !/no record found/i.test(String(r.body.message))) console.log(`        (cleanup ${label}: ${r.body.message})`);
      } catch (err) {
        console.log(`        (cleanup ${label} failed: ${err.message})`);
      }
    },
    /** HTTP call as a persona (null = signed out). Returns { http, body (unwrapped `response`), text, noRoute }. */
    call: async (who, method, path, body, extraHeaders = {}) => {
      const headers = { ...extraHeaders };
      if (who) {
        if (!tokens[who]) throw new Error(`no token for ${who}`);
        headers.token = tokens[who];
      }
      if (body !== undefined) headers["Content-Type"] = "application/json";
      const r = await fetch(api + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
      const text = await r.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* not JSON */ }
      return { http: r.status, body: json?.response ?? json ?? {}, text, noRoute: r.status === 403 && /Missing Authentication Token/.test(text) };
    },
  };
  /** Merged own + others' records of a generic collection (the API splits them by useQueryFilter). */
  ctx.listBoth = async (who, path, params = {}) => {
    const [o, m] = await Promise.all([
      ctx.call(who, "GET", path + q({ ...params, useQueryFilter: true, pageSize: 500 })),
      ctx.call(who, "GET", path + q({ ...params, useQueryFilter: false, pageSize: 500 })),
    ]);
    const map = new Map();
    [...rows(o.body), ...rows(m.body)].forEach((r) => r?.uid && !map.has(r.uid) && map.set(r.uid, r));
    return [...map.values()];
  };
  return ctx;
};
