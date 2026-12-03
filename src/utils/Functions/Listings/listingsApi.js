import { apiClient, apiErrorMessage, assertOk, responseBody, unwrapFirst, unwrapList } from "../Api/apiClient";
import { cleanLocation } from "../Users/profileApi";
import { PET_AMENITY_LABELS, PET_POLICY_LABELS, PLACE_TYPE_LABELS } from "../places/placesApi";

const optionsOf = (labels) => Object.entries(labels).map(([value, label]) => ({ value, label }));

/**
 * "List your business": one declarative config per listing type (field names = the stored record fields, as the mobile
 * app and admin panel use them). The form, payload whitelist and "My listings" all derive from this map, so adding a
 * field or a type is a config change. Ownership/verification are server-managed (new listings start unverified).
 *
 * Field types: text | tel | email | number | textarea | tags (comma list → string[]) | days (string[]) |
 * hours ([{from,to}] "hh:mm AM") | yesno ("Yes"/"No" string) | bool | select (options) | multi (options → string[]).
 * Options are strings or { value, label }. Keys may be dotted ("contact.phone" → { contact: { phone } }).
 * `api: "managePlaces"` types use the dedicated places API (create/update/delete/list) instead of /{type}, and are
 * approved through `status` (PUBLISHED) rather than `verified`.
 * `byIdPath` overrides the by-id base for PUT/DELETE when the gateway has no `/{type}/{uid}` route (default `/{type}`).
 */
export const WEEK_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export const LISTING_TYPES = {
  vets: {
    label: "Vet clinic",
    nameField: "name",
    google: true,
    fields: [
      { key: "name", label: "Vet's name", type: "text", required: true },
      { key: "clinicName", label: "Clinic name", type: "text" },
      { key: "mobile", label: "Phone", type: "tel", required: true },
      { key: "email", label: "Email", type: "email" },
      { key: "aboutUS", label: "About the clinic", type: "textarea" },
      { key: "veterinaryLicenseNumber", label: "Veterinary licence number", type: "text" },
      { key: "yearsOfExperience", label: "Years of experience", type: "text" },
      { key: "specializations", label: "Specialisations", type: "text" },
      { key: "consultationFee", label: "Consultation fee (₹)", type: "text" },
      { key: "services", label: "Services", type: "tags", hint: "Comma separated, e.g. Vaccination, Surgery" },
      { key: "languagesSpoken", label: "Languages spoken", type: "tags" },
      { key: "daysOfOperation", label: "Open on", type: "days" },
      { key: "availableHours", label: "Opening hours", type: "hours" },
    ],
  },
  creches: {
    label: "Pet day care / boarding",
    nameField: "crecheName",
    google: true,
    fields: [
      { key: "crecheName", label: "Day care name", type: "text", required: true },
      { key: "ownerName", label: "Owner name", type: "text" },
      { key: "mobile", label: "Phone", type: "tel", required: true },
      { key: "email", label: "Email", type: "email" },
      { key: "aboutUs", label: "About", type: "textarea" },
      { key: "capacity", label: "Capacity (pets)", type: "number" },
      { key: "pricingPerHour", label: "Price per hour (₹)", type: "number" },
      { key: "services", label: "Services", type: "tags" },
      { key: "separateAreaForDogs", label: "Separate area for dogs", type: "yesno" },
      { key: "liveCameraAcess", label: "Live camera access", type: "yesno" },
      { key: "feelingAndDietSupport", label: "Feeding & diet support", type: "yesno" },
      { key: "daysOfOperation", label: "Open on", type: "days" },
      { key: "availableHours", label: "Opening hours", type: "hours" },
      { key: "termsAndConditions", label: "Terms & conditions", type: "textarea" },
    ],
  },
  ngo: {
    label: "Animal welfare NGO",
    nameField: "organizationName",
    google: true,
    mirrorName: true, // NGO records also carry `name` = organizationName
    fields: [
      { key: "organizationName", label: "Organisation name", type: "text", required: true },
      { key: "registrationNumber", label: "Registration number", type: "text" },
      { key: "contactPersonName", label: "Contact person", type: "text" },
      { key: "mobile", label: "Phone", type: "tel", required: true },
      { key: "email", label: "Email", type: "email" },
      { key: "website", label: "Website", type: "text" },
      { key: "aboutUs", label: "About", type: "textarea" },
      { key: "services", label: "What you do", type: "tags", hint: "e.g. Rescue, Adoption, Sterilisation" },
      { key: "typeOfAnimalRescued", label: "Animals rescued", type: "tags" },
      { key: "initiatives", label: "Initiatives", type: "tags" },
      { key: "emergencyHelplineAvailable", label: "Emergency helpline", type: "yesno" },
      { key: "donationSupport", label: "Accepts donations", type: "yesno" },
      { key: "acceptedPayment", label: "Accepted payments", type: "tags" },
      { key: "adoptionProcess", label: "Adoption process", type: "textarea" },
      { key: "daysOfOperation", label: "Open on", type: "days" },
      { key: "availableHours", label: "Opening hours", type: "hours" },
    ],
  },
  services: {
    label: "Groomer, walker or trainer",
    nameField: "fullName",
    google: false,
    fields: [
      { key: "serviceType", label: "Service", type: "select", options: ["Dog Walker", "Dog Trainer", "Grooming Van"], required: true },
      { key: "fullName", label: "Your name / business name", type: "text", required: true },
      { key: "mobile", label: "Phone", type: "tel", required: true },
      { key: "email", label: "Email", type: "email" },
      { key: "description", label: "About your service", type: "textarea" },
      { key: "experienceYears", label: "Years of experience", type: "number" },
      { key: "specialSkills", label: "Skills", type: "tags", hint: "e.g. Puppy care, Reactive dogs" },
      { key: "preferredDogSizes", label: "Dog sizes", type: "tags", hint: "Small, Medium, Large" },
      { key: "languagesSpoken", label: "Languages spoken", type: "tags" },
      { key: "availableDays", label: "Available on", type: "days" },
      { key: "availableTimeSlots", label: "Time slots", type: "tags", hint: "Morning, Afternoon, Evening" },
      { key: "providesHomeService", label: "Comes to the customer's home", type: "bool" },
    ],
  },
  market: {
    label: "Pet shop",
    byIdPath: "/crud/market", // dev gateway has no /market/{uid}; the generic /crud/{collection}/{uid} route is equivalent

    nameField: "name",
    google: true,
    fields: [
      { key: "name", label: "Shop name", type: "text", required: true },
      { key: "mobile", label: "Phone", type: "tel", required: true },
      { key: "email", label: "Email", type: "email" },
      { key: "website", label: "Website", type: "text" },
      { key: "storeType", label: "How you sell", type: "multi", options: [{ value: "OFFLINE", label: "In store" }, { value: "ONLINE", label: "Online" }] },
      { key: "productCategories", label: "Product categories", type: "tags", hint: "e.g. Food, Toys, Grooming" },
      { key: "brands", label: "Brands", type: "tags" },
      { key: "acceptedPayment", label: "Accepted payments", type: "tags", hint: "e.g. Cash, UPI, Card" },
      { key: "daysOfOperation", label: "Open on", type: "days" },
      { key: "availableHours", label: "Opening hours", type: "hours" },
    ],
  },
  places: {
    label: "Pet-friendly place",
    nameField: "name",
    google: true,
    api: "managePlaces",
    fields: [
      { key: "placeType", label: "Type of place", type: "select", options: optionsOf(PLACE_TYPE_LABELS), required: true },
      { key: "name", label: "Name", type: "text", required: true },
      { key: "description", label: "Description", type: "textarea" },
      { key: "petPolicy", label: "Pet policy", type: "select", options: optionsOf(PET_POLICY_LABELS) },
      { key: "petAmenities", label: "Pet amenities", type: "multi", options: optionsOf(PET_AMENITY_LABELS) },
      { key: "petSizeLimit", label: "Pet size limit", type: "text" },
      { key: "contact.phone", label: "Phone", type: "tel" },
      { key: "contact.email", label: "Email", type: "email" },
      { key: "website", label: "Website", type: "text" },
      { key: "openingHours", label: "Opening hours", type: "textarea", hint: "e.g. Mon–Fri 9 AM – 9 PM" },
      {
        key: "status",
        label: "Visibility",
        type: "select",
        options: [
          { value: "PENDING_REVIEW", label: "Submit for review" },
          { value: "DRAFT", label: "Draft (hidden)" },
          { value: "CLOSED", label: "Closed" },
        ],
        editOnly: true,
      },
    ],
  },
};

const getPath = (obj, key) => key.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
const setPath = (obj, key, value) => {
  const parts = key.split(".");
  let target = obj;
  parts.slice(0, -1).forEach((p) => {
    if (!target[p] || typeof target[p] !== "object") target[p] = {};
    target = target[p];
  });
  target[parts[parts.length - 1]] = value;
};
export const optionValue = (o) => (typeof o === "string" ? o : o.value);
export const optionLabel = (o) => (typeof o === "string" ? o : o.label);

/** 24h "HH:MM" ⇄ stored "hh:mm AM" */
export const to12h = (hhmm) => {
  const [h, m] = String(hhmm || "").split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return "";
  const suffix = h >= 12 ? "PM" : "AM";
  return `${String(h % 12 || 12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${suffix}`;
};
export const to24h = (text) => {
  const match = String(text || "").trim().match(/^(\d{1,2}):(\d{2})\s*([AaPp][Mm])?$/);
  if (!match) return "";
  let h = Number(match[1]);
  const suffix = (match[3] || "").toUpperCase();
  if (suffix === "PM" && h < 12) h += 12;
  if (suffix === "AM" && h === 12) h = 0;
  return `${String(h).padStart(2, "0")}:${match[2]}`;
};

const asTags = (v) => (Array.isArray(v) ? v : String(v || "").split(",")).map((s) => String(s).trim()).filter(Boolean);

/** Form state for a type from a stored record (or an empty one). */
export const listingToForm = (type, record = {}) => {
  // Reads return the cover photo as `profilePhoto` (not in photos[]); keep it first so a save (first = isProfile) keeps it.
  const others = Array.isArray(record.photos) ? record.photos.filter((p) => p && p.url && !p.isIdProof) : [];
  const cover = typeof record.profilePhoto === "string" ? record.profilePhoto : record.profilePhoto?.url;
  const form = { location: record.location || {}, photos: cover && !others.some((p) => p.url === cover) ? [{ url: cover }, ...others] : others };
  LISTING_TYPES[type].fields.forEach((f) => {
    const v = getPath(record, f.key);
    if (f.type === "tags") form[f.key] = asTags(v).join(", ");
    else if (f.type === "days" || f.type === "multi") form[f.key] = Array.isArray(v) ? v : [];
    else if (f.type === "hours") form[f.key] = (Array.isArray(v) ? v : []).filter((h) => h && typeof h === "object").map((h) => ({ from: to24h(h.from), to: to24h(h.to) }));
    else if (f.type === "bool") form[f.key] = v === true || v === "true";
    else if (Array.isArray(v)) form[f.key] = v.filter(Boolean).join("\n"); // e.g. Google opening hours, one line per day
    else form[f.key] = v === undefined || v === null ? "" : String(v);
  });
  if (record.googlePlaceId) form.googlePlaceId = record.googlePlaceId;
  return form;
};

/** Required fields + city. Returns { field: message }. */
export const validateListing = (type, form) => {
  const errors = {};
  LISTING_TYPES[type].fields.forEach((f) => {
    if (f.required && !String(form[f.key] ?? "").trim()) errors[f.key] = "Required.";
    if (f.type === "email" && form[f.key] && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form[f.key])) errors[f.key] = "Enter a valid email.";
    if (f.type === "tel" && form[f.key] && String(form[f.key]).replace(/\D/g, "").length < 7) errors[f.key] = "Enter a valid phone number.";
    if (f.type === "number" && String(form[f.key] ?? "").trim() && !Number.isFinite(Number(form[f.key]))) errors[f.key] = "Enter a number.";
    if (f.type === "hours" && (form[f.key] || []).some((h) => !h.from || !h.to)) errors[f.key] = "Set both times for each slot.";
  });
  if (!String(form.location?.city || "").trim()) errors.city = "City is required.";
  return errors;
};

/** Request body: only configured fields (+ location, photos; googlePlaceId only when creating). */
export const buildListingPayload = (type, form, { creating } = {}) => {
  const config = LISTING_TYPES[type];
  const body = {};
  config.fields.forEach((f) => {
    if (f.editOnly && creating) return;
    const v = form[f.key];
    const allowed = f.options ? f.options.map(optionValue) : null;
    if (f.type === "tags") setPath(body, f.key, asTags(v));
    else if (f.type === "days") setPath(body, f.key, Array.isArray(v) ? v.filter((d) => WEEK_DAYS.includes(d)) : []);
    else if (f.type === "multi") setPath(body, f.key, Array.isArray(v) ? v.filter((x) => allowed.includes(x)) : []);
    else if (f.type === "hours") setPath(body, f.key, (v || []).filter((h) => h.from && h.to).map((h) => ({ from: to12h(h.from), to: to12h(h.to) })));
    else if (f.type === "number") {
      const s = String(v ?? "").trim();
      if (s) setPath(body, f.key, Number(s));
    } else if (f.type === "bool") setPath(body, f.key, Boolean(v));
    else if (f.type === "select") {
      // Enum-validated on the server: send only a known option (empty = leave unset).
      if (allowed.includes(v)) setPath(body, f.key, v);
    } else setPath(body, f.key, String(v ?? "").trim());
  });
  if (config.mirrorName) body.name = body[config.nameField];
  const location = cleanLocation(form.location);
  if (location) body.location = location;
  if (Array.isArray(form.photos)) body.photos = form.photos.map((p, i) => ({ url: p.url, isProfile: i === 0 }));
  if (creating && form.googlePlaceId) body.googlePlaceId = form.googlePlaceId;
  return body;
};

const write = async (request, fallbackMessage) => {
  try {
    const response = await request();
    assertOk(response, fallbackMessage);
    return unwrapFirst(response);
  } catch (err) {
    throw new Error(apiErrorMessage(err, fallbackMessage));
  }
};

const usesPlacesApi = (type) => LISTING_TYPES[type]?.api === "managePlaces";
const byIdUrl = (type, uid) => `${LISTING_TYPES[type]?.byIdPath || `/${type}`}/${encodeURIComponent(uid)}`;

export const createListing = (type, form) =>
  write(
    () => apiClient.post(usesPlacesApi(type) ? "/managePlaces/create" : `/${type}`, buildListingPayload(type, form, { creating: true })),
    "We couldn't create your listing."
  );

export const updateListing = (type, uid, form) =>
  write(
    () =>
      usesPlacesApi(type)
        ? apiClient.put("/managePlaces/update", { uid, ...buildListingPayload(type, form) })
        : apiClient.put(byIdUrl(type, uid), buildListingPayload(type, form)),
    "We couldn't save your listing."
  );

export const deleteListing = (type, uid) =>
  write(
    () => (usesPlacesApi(type) ? apiClient.delete("/managePlaces/delete", { params: { uid } }) : apiClient.delete(byIdUrl(type, uid))),
    "We couldn't remove your listing."
  );

/** All of my listings across types (default GET = mine; places via managePlaces/list, every status). */
export const fetchMyListings = async () => {
  const lists = await Promise.all(
    Object.keys(LISTING_TYPES).map((type) =>
      apiClient
        .get(usesPlacesApi(type) ? "/managePlaces/list" : `/${type}`, { params: usesPlacesApi(type) ? {} : { pageSize: 100 } })
        .then((r) => unwrapList(r).filter((rec) => rec?.uid && !rec.removed).map((record) => ({ type, record })))
        .catch(() => [])
    )
  );
  const time = (r) => Number(r.upddt || r.updatedAt || r.crdt || r.createdAt || 0);
  return lists.flat().sort((a, b) => time(b.record) - time(a.record));
};

export const listingName = (type, record) => record?.[LISTING_TYPES[type]?.nameField] || record?.name || "Untitled listing";

const PLACE_STATUS_TEXT = { PUBLISHED: "✓ Published", PENDING_REVIEW: "Awaiting review", DRAFT: "Draft (hidden)", CLOSED: "Closed" };

/** Approval state for "My listings": places use `status`, the rest the `verified` flag. */
export const listingStatus = (type, record) => {
  if (usesPlacesApi(type)) return { text: PLACE_STATUS_TEXT[record?.status] || record?.status || "Awaiting review", approved: record?.status === "PUBLISHED" };
  return record?.verified ? { text: "✓ Verified", approved: true } : { text: "Awaiting verification", approved: false };
};

/** Google Maps prefill: step 1 search (≥ 2 chars), step 2 details → { draft, canCreate, alreadyListed, attribution }. */
export const searchGooglePlaces = async (query, entityType, coords) => {
  const params = { query: String(query || "").trim(), entityType, limit: 8 };
  if (coords?.lat && coords?.long) Object.assign(params, { lat: coords.lat, long: coords.long });
  const body = responseBody(await apiClient.get("/userOperations/searchGooglePlaces", { params })) || {};
  if (body.status === "error") throw new Error(body.message || "Google search failed.");
  return { places: Array.isArray(body.record) ? body.record : [], attribution: body.attribution || "" };
};

export const googlePlaceDetails = async (placeId, entityType) => {
  const body = responseBody(await apiClient.get("/userOperations/googlePlaceDetails", { params: { placeId, entityType } })) || {};
  if (body.status === "error") throw new Error(body.message || "Couldn't load that place.");
  return body.record || {};
};
