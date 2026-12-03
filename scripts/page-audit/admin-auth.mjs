// Admin (Cognito) id token for the audit scripts, from either:
//   --credentials-file=<json { "username", "password" }>  → POST /auth/signIn (fresh 24 h token every run), or
//   --token-file=<file with an id token>                   (or env ADMIN_TOKEN_FILE).
// Credentials / tokens are read from files outside the repo and never printed.
import { readFileSync } from "node:fs";

const arg = (name) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || "").split("=").slice(1).join("=");

const findJwt = (o) => {
  if (!o || typeof o !== "object") return null;
  for (const [k, v] of Object.entries(o)) {
    if (/^id_?token$/i.test(k) && typeof v === "string" && v.split(".").length === 3) return v;
    const nested = findJwt(v);
    if (nested) return nested;
  }
  return null;
};

/** Resolves the admin id token, or null when neither option is given. Throws when sign-in fails. */
export const resolveAdminToken = async (apiBase) => {
  const credentialsFile = arg("credentials-file") || process.env.ADMIN_CREDENTIALS_FILE;
  if (credentialsFile) {
    const { username, password } = JSON.parse(readFileSync(credentialsFile, "utf8"));
    const r = await fetch(`${apiBase}/auth/signIn`, {
      method: "POST",
      headers: { accept: "application/json", "Content-Type": "application/json", token: "" },
      body: JSON.stringify({ username, password }),
    });
    const body = await r.json().catch(() => ({}));
    const token = findJwt(body.response ?? body);
    if (!token) throw new Error(`admin sign-in failed (HTTP ${r.status})`);
    return token;
  }
  const tokenFile = arg("token-file") || process.env.ADMIN_TOKEN_FILE;
  return tokenFile ? readFileSync(tokenFile, "utf8").trim() : null;
};
