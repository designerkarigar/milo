import { StaticMediaBaseUrl } from "../../Constants/Url";

/**
 * Extract S3 object key from a full HTTPS URL (path-style or virtual-hosted).
 * Path-style: https://s3.<region>.amazonaws.com/<bucket>/<key segments...>
 * Virtual-hosted: https://<bucket>.s3.<region>.amazonaws.com/<key segments...>
 */
export function parseAwsS3HttpUrlToObjectKey(url) {
  if (!url || typeof url !== "string") return "";
  const u = url.trim();
  if (!u.startsWith("http://") && !u.startsWith("https://")) return "";
  try {
    const parsed = new URL(u);
    const host = parsed.hostname.toLowerCase();
    const segments = parsed.pathname.split("/").filter(Boolean);
    if (!segments.length) return "";

    // Path-style: s3.ap-south-1.amazonaws.com/bucket/key/...
    if (host.startsWith("s3.") && host.endsWith(".amazonaws.com") && segments.length >= 2) {
      return segments.slice(1).join("/");
    }

    // Virtual-hosted: bucket.s3.ap-south-1.amazonaws.com/key/...
    const vh = host.match(/^([^.]+)\.s3[.-][a-z0-9-]+\.amazonaws\.com$/i);
    if (vh && segments.length >= 1) {
      return segments.join("/");
    }
  } catch {
    /* ignore */
  }
  return "";
}

/** Encode each path segment (@, spaces, etc.) without breaking slashes — matches uploadImage encodedS3Key. */
function encodeRelativeMediaPath(path) {
  const trimmed = path.replace(/^\/+/, "");
  return trimmed
    .split("/")
    .filter((seg) => seg.length > 0)
    .map((segment) => {
      try {
        return encodeURIComponent(decodeURIComponent(segment));
      } catch {
        return encodeURIComponent(segment);
      }
    })
    .join("/");
}

const mediaUrlForKey = (key) => {
  const base = StaticMediaBaseUrl.endsWith("/") ? StaticMediaBaseUrl : `${StaticMediaBaseUrl}/`;
  return `${base}${encodeRelativeMediaPath(key)}`;
};

/**
 * Loadable URL for a stored media reference:
 * - object keys (`user/pets/x.jpg`) → CloudFront;
 * - raw S3 HTTPS URLs (path-style or virtual-hosted) → CloudFront too: the bucket is private, so the browser gets
 *   403 XML from S3 (Chrome blocks it as ORB). Lost & Found and pets store many of these;
 * - other URLs (Firebase / Google Storage, CloudFront, data:, blob:) unchanged.
 */
export const resolveS3Url = (url) => {
  if (!url || typeof url !== "string") return "";
  const s = url.trim();
  if (!s) return "";
  if (s.startsWith("data:") || s.startsWith("blob:")) return s;
  if (s.startsWith("http://") || s.startsWith("https://")) {
    const key = parseAwsS3HttpUrlToObjectKey(s);
    return key ? mediaUrlForKey(key) : s;
  }
  return mediaUrlForKey(s);
};

/** Same as resolveS3Url (kept for existing callers). */
export const resolveS3UrlForDisplay = resolveS3Url;
