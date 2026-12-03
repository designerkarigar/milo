import { apiClient, unwrapList } from "../Api/apiClient";

const list = (value) => (Array.isArray(value) ? value.filter(Boolean) : typeof value === "string" && value.trim() ? [value.trim()] : []);
const yes = (value) => value === true || /^(yes|true)$/i.test(String(value || "").trim());

/** Display shape for an NGO record. */
export const normalizeNgo = (r) => {
  if (!r || !r.uid) return null;
  const name = String(r.organizationName || r.name || "").trim();
  if (!name) return null;
  const photo = r.profilePhoto || (Array.isArray(r.photos) ? r.photos.find((p) => p && p.url && !p.isIdProof)?.url : "") || "";
  return {
    uid: r.uid,
    name,
    contactPerson: r.contactPersonName || "",
    phone: r.mobile || "",
    email: r.email || "",
    website: r.website || "",
    about: r.aboutUs || "",
    history: r.historybackground || "",
    initiatives: list(r.initiatives),
    services: list(r.services),
    animals: list(r.typeOfAnimalRescued),
    days: list(r.daysOfOperation),
    hours: Array.isArray(r.availableHours) ? r.availableHours : [],
    adoptionProcess: r.adoptionProcess || "",
    emergencyHelpline: yes(r.emergencyHelplineAvailable),
    acceptsDonations: yes(r.donationSupport),
    payments: list(r.acceptedPayment),
    location: r.location || {},
    city: r.location?.city || "",
    photo,
    verified: r.verified === true,
  };
};

/** Public NGO directory (GET /web/ngo, no token needed). */
export const fetchNgos = async () => {
  const response = await apiClient.get("/web/ngo", { params: { pageSize: 200 }, skipAuth: true });
  return unwrapList(response).map(normalizeNgo).filter(Boolean);
};

/** Website text → safe http(s) URL or "" (records store values like "www.milo.social"). */
export const toSafeUrl = (value) => {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
};
