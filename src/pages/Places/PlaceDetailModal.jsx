import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { StyledPlaceModal } from "./styledComponent";
import EntityReviews from "../../components/EntityReviews";
import { PET_AMENITY_LABELS, PET_POLICY_LABELS, PLACE_TYPE_LABELS, formatOpeningHours, labelOf, placePhoto } from "../../utils/Functions/places/placesApi";
import { resolveS3Url } from "../../utils/Functions/Others/resolveS3Url";
import { SafeImage } from "../../components/SafeImage/SafeImage";

/** Contact may be a string or an object like { phone, email }. */
export const contactLines = (contact) => {
  if (!contact) return [];
  if (typeof contact === "string") return [contact];
  if (typeof contact === "object") return Object.entries(contact).filter(([, v]) => v).map(([k, v]) => `${k.charAt(0).toUpperCase()}${k.slice(1)}: ${v}`);
  return [];
};

const safeWebsite = (url) => {
  try {
    const parsed = new URL(String(url));
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : "";
  } catch {
    return "";
  }
};

export const PlaceDetailModal = ({ place, onClose }) => {
  useEffect(() => {
    if (!place) return undefined;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [place, onClose]);

  if (!place || typeof document === "undefined") return null;
  const photo = placePhoto(place);
  const loc = place.location || {};
  const address = [loc.address, loc.city, loc.state, loc.zip, loc.country].filter(Boolean).join(", ");
  const amenities = Array.isArray(place.petAmenities) ? place.petAmenities : [];
  const hours = formatOpeningHours(place.openingHours);
  const website = safeWebsite(place.website);
  const mapsUrl = loc.lat && loc.long ? `https://www.google.com/maps/search/?api=1&query=${loc.lat},${loc.long}` : address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` : "";

  return createPortal(
    <StyledPlaceModal>
      <div className="pm-overlay" role="presentation" onClick={onClose}>
        <div className="pm-content" role="dialog" aria-modal="true" aria-labelledby="pm-title" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="pm-close" aria-label="Close" onClick={onClose}>
            ×
          </button>
          <div className="pm-sub">{labelOf(PLACE_TYPE_LABELS, place.placeType)}</div>
          <h2 id="pm-title">{place.name || "Pet-friendly place"}</h2>
          <SafeImage className="pm-photo" src={resolveS3Url(photo)} alt="" hideOnError />

          {place.description ? (
            <div className="pm-section">
              <p className="pm-row">{place.description}</p>
            </div>
          ) : null}

          <div className="pm-section">
            <h3>Pets</h3>
            <p className="pm-row">{labelOf(PET_POLICY_LABELS, place.petPolicy) || (place.petFriendly ? "Pet friendly" : "Ask the venue")}</p>
            {place.petSizeLimit ? <p className="pm-row">Size limit: {place.petSizeLimit}</p> : null}
            {amenities.length ? (
              <div className="pm-chips" style={{ marginTop: 6 }}>
                {amenities.map((a) => (
                  <span key={a} className="pm-chip">
                    {labelOf(PET_AMENITY_LABELS, a)}
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <div className="pm-section">
            <h3>Visit</h3>
            {address ? <p className="pm-row">{address}</p> : null}
            {hours ? (
              <p className="pm-row" style={{ whiteSpace: "pre-line" }}>
                {hours.includes("\n") ? `Hours:\n${hours}` : `Hours: ${hours}`}
              </p>
            ) : null}
            {contactLines(place.contact).map((line) => (
              <p key={line} className="pm-row">
                {line}
              </p>
            ))}
            {website ? (
              <p className="pm-row">
                <a href={website} target="_blank" rel="noopener noreferrer">
                  Website
                </a>
              </p>
            ) : null}
            {mapsUrl ? (
              <p className="pm-row">
                <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
                  Open in Google Maps
                </a>
              </p>
            ) : null}
          </div>

          {place.uid ? (
            <div className="pm-section">
              <EntityReviews serviceType="places" serviceUID={place.uid} />
            </div>
          ) : null}
        </div>
      </div>
    </StyledPlaceModal>,
    document.body
  );
};

export default PlaceDetailModal;
