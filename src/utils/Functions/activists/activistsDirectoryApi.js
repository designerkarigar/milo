import { apiClient, unwrapList } from "../Api/apiClient";
import { fetchEntireCollection } from "../Api/fetchEntireCollection";

const list = (value) =>
  Array.isArray(value)
    ? value.map((v) => String(v || "").trim()).filter(Boolean)
    : typeof value === "string" && value.trim()
      ? value.split(",").map((v) => v.trim()).filter(Boolean)
      : [];
const yes = (value) => value === true || /^(yes|true)$/i.test(String(value || "").trim());

/** Display shape for an activist record. Contact fields are only present for signed-in readers. */
export const normalizeActivist = (r) => {
  if (!r || !r.uid) return null;
  const name = String(r.fullName || [r.firstName, r.lastName].filter(Boolean).join(" ") || "").trim();
  if (!name) return null;
  const photo = r.profilePhoto || (Array.isArray(r.photos) ? r.photos.find((p) => p && p.url && !p.isIdProof)?.url : "") || "";
  return {
    uid: r.uid,
    name,
    about: String(r.aboutUs || "").trim(),
    experience: String(r.pastRescueExperience || "").trim(),
    animals: list(r.preferredAnimalType),
    skills: list(r.skillsAndExpertise),
    availability: list(r.availability),
    transport: list(r.modeOfTransport),
    emergency: yes(r.emergencyResponseWillingness),
    phone: r.mobile || "",
    email: r.email || "",
    city: r.location?.city || "",
    photo,
    verified: r.verified === true,
  };
};

/**
 * Activists directory: verified activists only.
 * Signed out → public GET /web/activists (the backend hides unverified activists and contact details from guests).
 * Signed in  → GET /activists (incl. the reader's own record), with phone/email.
 */
export const fetchActivists = async ({ signedIn }) => {
  const records = signedIn
    ? await fetchEntireCollection("/activists")
    : unwrapList(await apiClient.get("/web/activists", { params: { pageSize: 200 }, skipAuth: true }));
  return records.map(normalizeActivist).filter((a) => a && a.verified);
};

export const matchesActivist = (a, { text, city, animal }) => {
  if (city && !a.city.toLowerCase().includes(city.trim().toLowerCase())) return false;
  if (animal && !a.animals.some((x) => x.toLowerCase() === animal.toLowerCase())) return false;
  const needle = String(text || "").trim().toLowerCase();
  if (!needle) return true;
  return [a.name, a.about, a.city, ...a.skills, ...a.animals].some((v) => String(v || "").toLowerCase().includes(needle));
};
