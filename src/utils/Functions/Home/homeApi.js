import { apiClient, responseBody } from "../Api/apiClient";

/**
 * Personalised home (`/home`): signed-in only (guests would use `/web/home`). GET serves the user's stored
 * location + pets (pre-computed when available); POST `{ lat, long }` serves a live feed for a custom location.
 * The backend already hides soft-removed listings and unapproved zeals and redacts owner-only fields.
 *
 * Sections are config-driven: add an entry to show another backend section. `photo` returns the first image URL,
 * `href` the page that shows the record.
 */
const firstPhoto = (r) => (Array.isArray(r?.photos) ? r.photos.find((p) => p?.url && !p.isIdProof)?.url : null) || (Array.isArray(r?.files) ? r.files.find((f) => f?.url)?.url : null) || null;
const cityOf = (r) => r?.location?.city || "";
const titleCase = (s) => String(s || "").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

export const HOME_SECTIONS = [
  {
    key: "lostAndFound",
    title: "Lost & found near you",
    more: "/lost-found",
    include: (r) => ["LOST", "FOUND"].includes(String(r.status).toUpperCase()),
    name: (r) => `${String(r.status).toUpperCase() === "LOST" ? "Lost" : "Found"}: ${r.name || titleCase(r.breed) || titleCase(r.petType) || "Pet"}`,
    href: (r) => `/lost-found/${encodeURIComponent(r.uid)}`,
  },
  { key: "pets", title: "Pets you may like", more: "/match-making", name: (r) => r.name || "Pet", sub: (r) => [titleCase(r.breed), cityOf(r)].filter(Boolean).join(" · "), href: (r) => `/pet/${encodeURIComponent(r.uid)}` },
  { key: "vets", title: "Vets", more: "/vets", name: (r) => r.clinicName || r.name || "Vet clinic", href: () => "/vets" },
  { key: "creches", title: "Day care", more: "/daycare", name: (r) => r.crecheName || "Day care", href: () => "/daycare" },
  { key: "services", title: "Groomers, walkers & trainers", more: "/pet-services", name: (r) => r.businessName || r.ownerName || "Pet service", href: () => "/pet-services" },
  { key: "ngo", title: "NGOs", more: "/ngos", name: (r) => r.organizationName || "NGO", href: () => "/ngos" },
  { key: "market", title: "Pet shops", more: "/marketplace", name: (r) => r.name || "Pet shop", href: () => "/marketplace" },
  {
    key: "staticZeal",
    title: "From the community",
    more: "/community",
    include: (r) => r.verified === true, // approved posts only (the deployed Lambda doesn't filter home zeals yet)
    name: (r) => r.title || r.description || "Community post",
    sub: () => "",
    href: () => "/community",
  },
  { key: "events", title: "Events", more: "/events", name: (r) => r.name || "Event", sub: (r) => [r.date, r.place || cityOf(r)].filter(Boolean).join(" · "), href: () => "/events" },
];

export const MAX_CARDS_PER_SECTION = 8;

/** Display card for one record of a section. */
export const cardOf = (section, record) => ({
  key: record.uid,
  title: section.name(record),
  subtitle: section.sub ? section.sub(record) : cityOf(record),
  image: firstPhoto(record),
  href: section.href(record),
  verified: record.verified === true,
});

/** Sections with at least one card, in config order: [{ key, title, more, cards }]. */
export const buildHomeSections = (record) =>
  HOME_SECTIONS.map((section) => {
    const rows = (Array.isArray(record?.[section.key]) ? record[section.key] : []).filter((r) => r?.uid && !r.removed && (!section.include || section.include(r)));
    return { key: section.key, title: section.title, more: section.more, cards: rows.slice(0, MAX_CARDS_PER_SECTION).map((r) => cardOf(section, r)) };
  }).filter((s) => s.cards.length > 0);

/** The home feed for the signed-in user; `coords` ({lat,long}) switches to a live feed around that point. */
export const fetchHome = async (coords) => {
  const response = coords?.lat && coords?.long ? await apiClient.post("/home", { lat: coords.lat, long: coords.long }) : await apiClient.get("/home");
  const body = responseBody(response);
  if (body?.status !== "ok") throw new Error(body?.message || "We couldn't load your recommendations.");
  return buildHomeSections(body.record || {});
};
