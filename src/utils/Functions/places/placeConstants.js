// Controlled vocabularies validated by the backend on /managePlaces writes.
export const PLACE_TYPES = [
  "STORE",
  "RESTAURANT",
  "CAFE",
  "HOTEL",
  "MALL",
  "THEATER",
  "PARK",
  "BEACH",
  "EVENT",
  "GYM",
  "SALON",
  "OTHER",
];

export const PET_POLICIES = [
  "WELCOME",
  "LEASHED_ONLY",
  "SMALL_PETS_ONLY",
  "OUTDOOR_ONLY",
  "DESIGNATED_AREA",
  "SERVICE_ANIMALS_ONLY",
];

export const PET_AMENITIES = [
  "WATER_BOWLS",
  "PET_MENU",
  "PLAY_AREA",
  "WASTE_STATIONS",
  "PET_SEATING",
  "PET_PARKING",
  "GROOMING",
];

// PUBLISHED is admin-only and is how a venue gets approved (places have no `verified` flag).
export const PLACE_STATUSES = ["PENDING_REVIEW", "PUBLISHED", "DRAFT", "CLOSED"];

export const PLACE_SOURCES = ["ADMIN", "USER"];

export const PLACE_STATUS_COLORS = {
  PUBLISHED: "success",
  PENDING_REVIEW: "warning",
  DRAFT: "secondary",
  CLOSED: "danger",
};

export const humanizeEnum = (value) =>
  value
    ? String(value)
        .toLowerCase()
        .split("_")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ")
    : "";
