export const EMPTY_LOCATION = { address: "", city: "", state: "", zip: "", country: "", lat: "", long: "" };

/** Form-friendly copy of a stored location (missing keys → ""). */
export const toLocationForm = (location) => ({
  ...EMPTY_LOCATION,
  ...Object.fromEntries(Object.entries(location || {}).filter(([key]) => key in EMPTY_LOCATION).map(([key, value]) => [key, value ?? ""])),
});

const blank = (value) => !String(value ?? "").trim();

/** Profile form: first name required; mobile optional but must look like a phone number. */
export const validateProfile = (values) => {
  const errors = {};
  if (blank(values.firstName)) errors.firstName = "First name is required.";
  const mobile = String(values.mobile ?? "").trim();
  if (mobile) {
    const digits = mobile.replace(/\D/g, "");
    if (!/^\+?[0-9 ()-]+$/.test(mobile) || digits.length < 7 || digits.length > 15) errors.mobile = "Enter a valid phone number.";
  }
  if (String(values.about ?? "").length > 500) errors.about = "Keep it under 500 characters.";
  return errors;
};

/** Address: a name plus city, state and country (what lost-pet alerts match on). */
export const validateAddress = ({ name, location }, existingNames = []) => {
  const errors = {};
  const trimmed = String(name ?? "").trim();
  if (!trimmed) errors.name = "Give this address a name, e.g. Home.";
  else if (trimmed.length > 40) errors.name = "Keep the name under 40 characters.";
  else if (existingNames.some((n) => n.toLowerCase() === trimmed.toLowerCase())) errors.name = "You already have an address with this name.";
  ["city", "state", "country"].forEach((key) => {
    if (blank(location?.[key])) errors[key] = "Required.";
  });
  return errors;
};

/** "Flat 2, MG Road, Noida, UP 201301, India" — skips empty parts. */
export const formatLocation = (location) => {
  if (!location) return "";
  const region = [location.state, location.zip].filter((v) => !blank(v)).join(" ");
  return [location.address, location.city, region, location.country].filter((v) => !blank(v)).join(", ");
};
