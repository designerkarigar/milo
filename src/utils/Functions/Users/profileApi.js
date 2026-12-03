import { apiClient, apiErrorMessage, assertOk, unwrapFirst } from "../Api/apiClient";

/** Profile fields a user may edit. Anything else (roles, verified, ids, devices) is never sent. */
export const EDITABLE_PROFILE_FIELDS = ["firstName", "lastName", "mobile", "about", "location"];

/** Location keys the backend stores; lat/long only when both are real numbers (they feed the geo index). */
export const cleanLocation = (location) => {
  if (!location || typeof location !== "object") return undefined;
  const cleaned = {};
  ["address", "city", "state", "zip", "country"].forEach((key) => {
    const value = typeof location[key] === "string" ? location[key].trim() : location[key];
    if (value !== undefined && value !== null && value !== "") cleaned[key] = String(value);
  });
  const lat = Number(location.lat);
  const long = Number(location.long);
  const hasCoords = location.lat !== "" && location.lat !== null && location.lat !== undefined && location.long !== "" && location.long !== null && location.long !== undefined;
  if (hasCoords && Number.isFinite(lat) && Number.isFinite(long) && Math.abs(lat) <= 90 && Math.abs(long) <= 180) {
    cleaned.lat = lat;
    cleaned.long = long;
  }
  return cleaned;
};

/** Builds the PUT /user body from form values: whitelisted keys only, strings trimmed. */
export const buildProfilePayload = (values) => {
  const payload = {};
  EDITABLE_PROFILE_FIELDS.forEach((key) => {
    if (!(key in (values || {}))) return;
    if (key === "location") {
      const location = cleanLocation(values.location);
      if (location) payload.location = location;
    } else {
      payload[key] = typeof values[key] === "string" ? values[key].trim() : values[key];
    }
  });
  return payload;
};

/**
 * PUT /user `photos` body that replaces the profile photo with `image` (raw base64) and keeps every other photo
 * as-is. The backend stores the base64 in Firebase Storage and saves its path (managePhotos). `currentPhotos` is the
 * read shape: the profile photo comes back separately as `profilePhoto`, so `photos[]` already excludes it.
 */
export const buildProfilePhotoPayload = (currentPhotos, image, contentType) => ({
  photos: [
    { isProfile: true, image, contentType },
    ...(Array.isArray(currentPhotos) ? currentPhotos : [])
      .filter((p) => p && p.url && !p.isProfile)
      .map((p) => ({ ...p, isProfile: false })),
  ],
});

/** Replaces the signed-in user's profile photo. */
export const updateMyProfilePhoto = async (currentPhotos, image, contentType) => {
  try {
    const response = await apiClient.put("/user", buildProfilePhotoPayload(currentPhotos, image, contentType));
    assertOk(response, "We couldn't update your photo.");
    return unwrapFirst(response);
  } catch (err) {
    throw new Error(apiErrorMessage(err, "We couldn't update your photo."));
  }
};

/** Updates the signed-in user's profile (PUT /user). Returns the updated record when the API sends one. */
export const updateMyProfile = async (values) => {
  try {
    const response = await apiClient.put("/user", buildProfilePayload(values));
    assertOk(response, "We couldn't save your profile.");
    return unwrapFirst(response);
  } catch (err) {
    throw new Error(apiErrorMessage(err, "We couldn't save your profile."));
  }
};
