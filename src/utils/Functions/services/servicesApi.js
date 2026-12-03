import { apiClient, apiErrorMessage, assertOk, unwrapList } from "../Api/apiClient";

/** Provider categories stored in `serviceType` on /services records (display order). */
export const SERVICE_CATEGORIES = ["Grooming Van", "Dog Walker", "Dog Trainer"];

const firstText = (...values) => values.map((v) => (typeof v === "string" ? v.trim() : "")).find(Boolean) || "";
const list = (value) => (Array.isArray(value) ? value.filter(Boolean) : typeof value === "string" && value.trim() ? [value.trim()] : []);

/**
 * One shape for the several provider record layouts on /services (individual walkers/trainers vs grooming-van
 * businesses). Private fields (bank, ID, DOB) are never read here — the API also strips them for non-owners.
 */
export const normalizeProvider = (r) => {
  if (!r || !r.uid) return null;
  const name = firstText(r.businessName, r.fullName, r.name, r.ownerName);
  if (!name) return null; // incomplete records (only ids) aren't listable
  const photo = r.profilePhoto || (Array.isArray(r.photos) ? r.photos.find((p) => p && p.url && !p.isIdProof)?.url : "") || "";
  return {
    uid: r.uid,
    userName: r.userName,
    name,
    category: firstText(r.serviceType, r.businessType) || "Pet service",
    about: firstText(r.description, r.aboutUs, r.about),
    phone: firstText(r.mobile, r.phoneNumber),
    email: firstText(r.email),
    city: r.location?.city || "",
    location: r.location || {},
    photo,
    experienceYears: Number(r.experienceYears ?? r.yearsOfExperience) || 0,
    skills: [...list(r.specialSkills), ...list(r.servicesOffered), ...list(r.services)],
    petSizes: [...list(r.preferredDogSizes), ...list(r.petSizesHandled)],
    days: list(r.availableDays),
    slots: list(r.availableTimeSlots),
    languages: list(r.languagesSpoken),
    homeService: Boolean(r.providesHomeService || r.onSiteAvailable),
    verified: r.verified === true,
    summary: r.summary,
  };
};

/** All listable providers (signed-in: the dev gateway has no public /web/services route). */
export const fetchServiceProviders = async () => {
  const response = await apiClient.get("/services", { params: { useQueryFilter: true, pageSize: 200 } });
  return unwrapList(response).map(normalizeProvider).filter(Boolean);
};

const pad = (n) => String(n).padStart(2, "0");
/** yyyy-mm-dd (date input) → dd/mm/yyyy (booking API). */
export const toApiDate = (isoDate) => {
  const [y, m, d] = String(isoDate || "").split("-");
  return y && m && d ? `${pad(d)}/${pad(m)}/${y}` : "";
};

/**
 * Booking request to a provider: POST /bookings/services. Providers list no fixed price, so the request goes in
 * at ₹0 and the provider confirms the price (booking starts as CREATED, provider accepts/rejects).
 */
export const createServiceBooking = async (provider, { date, time, notes }) => {
  const bookingDate = toApiDate(date);
  if (!bookingDate || !time) throw new Error("Choose a date and time.");
  const body = {
    serviceUID: provider.uid,
    bookingDate,
    bookingTime: time,
    noOfDays: 1,
    expBillAmount: 0,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata",
    providerName: provider.name,
    serviceCategory: provider.category,
  };
  const trimmed = String(notes || "").trim();
  if (trimmed) body.notes = trimmed;
  try {
    const response = await apiClient.post("/bookings/services", body);
    assertOk(response, "We couldn't send your booking request.");
    return response.data;
  } catch (err) {
    throw new Error(apiErrorMessage(err, "We couldn't send your booking request."));
  }
};
