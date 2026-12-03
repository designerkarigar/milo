import React from "react";
import {
  formatLostFoundLastSeenLine,
  formatTimeSince,
  getLostFoundStableId,
  haversineKm,
  hasVisibleReporterContact,
  pickLostFoundSightingCount,
} from "../../utils/Functions/LostFound/lostFoundUtils";
import { LostFoundPetPhoto } from "./LostFoundPetPhoto";

function truncate(text, max = 140) {
  const s = String(text || "").trim();
  if (s.length <= max) return s;
  return `${s.slice(0, max).trim()}…`;
}

function petEmoji(type) {
  const t = String(type || "").toUpperCase();
  if (t.includes("CAT")) return "🐱";
  if (t.includes("DOG")) return "🐶";
  if (t.includes("RABBIT") || t.includes("BUNNY")) return "🐇";
  if (t.includes("BIRD")) return "🐦";
  return "🐾";
}

function genderIcon(g) {
  const u = String(g || "").toLowerCase();
  if (u === "male" || u === "m") return "♂";
  if (u === "female" || u === "f") return "♀";
  return "◯";
}

function heroTitle(it, variant) {
  const name = String(it?.name || "").trim();
  const breed = String(it?.breed || "").trim();
  if (name && name.toLowerCase() !== "unknown") return name;
  if (breed && breed.toLowerCase() !== "unknown") return breed;
  return variant === "found" ? "Found friend" : "Missing friend";
}

function heroSub(it) {
  const locLine = formatLostFoundLastSeenLine(it);
  if (locLine && locLine !== "—") return `Near ${locLine}`;
  const d = String(it?.description || "").trim();
  if (d.length) return truncate(d, 96);
  return "Community alert · help reunite a family";
}

function metaFor(it, userCoords) {
  const city = it?.location?.city || it?.city || "—";
  const timeSince = formatTimeSince(it?.reportedAt || it?.upddt || it?.crdt);
  let distanceLabel = "—";
  if (userCoords && it?.location?.lat && it?.location?.long) {
    const km = haversineKm(userCoords, { lat: it.location.lat, long: it.location.long });
    if (typeof km === "number") distanceLabel = `${km.toFixed(1)} km`;
  }
  return { city, timeSince, distanceLabel };
}

export function LostFoundReportCard({
  variant,
  item,
  userCoords,
  defaultPhoto,
  sightingCount,
  onViewDetails,
  onReportSighting,
  onContactReporter,
  onNotifyNoContact,
  onNotifyNoId,
  rootProps = {},
}) {
  const { className = "", style, ...restRootProps } = rootProps;
  const displayVariant = variant === "found" || variant === "reunited" ? variant : "lost";
  const rowId = item ? getLostFoundStableId(item) : "";
  const embeddedSightingCount = item ? pickLostFoundSightingCount(item) : null;
  const sightCountDisplay = typeof sightingCount === "number" ? sightingCount : embeddedSightingCount ?? 0;
  const meta = metaFor(item, userCoords);

  return (
    <div
      className={`floating-card floating-card-top lf-card-v2 deck-surface-${displayVariant} ${className}`.trim()}
      style={style}
      {...restRootProps}
    >
      <div className="lf-card-decor" aria-hidden>
        <span className="lf-blob lf-blob-a" />
        <span className="lf-blob lf-blob-b" />
        <span className="lf-paw" />
      </div>

      <div className="lf-card-photo-wrap">
        <div className="floating-card-photo lf-photo-v2">
          <LostFoundPetPhoto record={item} fallbackSrc={defaultPhoto} alt={item?.name || "Pet"} />
          <div className="lf-photo-fade" aria-hidden />
        </div>

        <div className="lf-photo-overlays">
          <span className={`lf-pill-status lf-pill-${displayVariant}`}>
            {displayVariant === "lost" ? "🔴 LOST" : displayVariant === "found" ? "🟢 FOUND" : "🟣 REUNITED"}
          </span>
          <span className="lf-pill-active-search">
            {displayVariant === "reunited" ? "✨ Back home" : item?.verified ? "✨ Matched" : "🟡 Active search"}
          </span>
          {displayVariant === "lost" ? (
            <span className="lf-sightings-bubble lf-deck-interactive" aria-hidden>
              👀 {sightCountDisplay} sighting{sightCountDisplay === 1 ? "" : "s"} nearby
            </span>
          ) : null}
        </div>
      </div>

      <div className="floating-card-body lf-body-v2">
        <h3 className="lf-hero-title">{heroTitle(item, variant)}</h3>
        <p className="lf-hero-sub">{heroSub(item)}</p>
        <p className="lf-desc-v2">{truncate(item?.description, 140)}</p>

        <div className="lf-chip-row lf-deck-interactive">
          <span className="lf-chip">
            {petEmoji(item?.petType)} {String(item?.petType || "Pet").toUpperCase()}
          </span>
          <span className="lf-chip">
            {petEmoji(item?.breed || item?.petType)} {item?.breed || "—"}
          </span>
          <span className="lf-chip">⚪ {item?.color || "—"}</span>
          <span className="lf-chip">
            {genderIcon(item?.gender)} {item?.gender || "—"}
          </span>
          <span className="lf-chip">📍 {meta.city}</span>
          <span className="lf-chip">🕒 {meta.timeSince}</span>
          <span className="lf-chip">📏 {meta.distanceLabel}</span>
        </div>

        <button
          type="button"
          className="lf-link-details lf-deck-interactive"
          onPointerDown={(ev) => ev.stopPropagation()}
          onClick={() => (rowId ? onViewDetails(rowId) : onNotifyNoId?.())}
        >
          Open full report →
        </button>
      </div>

      <div
        className="floating-card-actions lf-actions-v2"
        onPointerDown={(ev) => ev.stopPropagation()}
        onPointerUp={(ev) => ev.stopPropagation()}
      >
        {displayVariant === "lost" ? (
          <>
            <button
              type="button"
              className="lf-btn-primary lf-deck-interactive"
              onPointerDown={(ev) => ev.stopPropagation()}
              onClick={() => {
                if (!rowId) {
                  onNotifyNoId?.();
                  return;
                }
                if (typeof onReportSighting === "function") {
                  onReportSighting(rowId);
                } else {
                  onViewDetails(rowId);
                }
              }}
            >
              👀 I saw this pet
            </button>
            <button
              type="button"
              className="lf-btn-ghost lf-deck-interactive"
              onPointerDown={(ev) => ev.stopPropagation()}
              onClick={() => {
                if (!hasVisibleReporterContact(item)) {
                  onNotifyNoContact?.();
                  return;
                }
                onContactReporter?.(item);
              }}
            >
              💬 Contact
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="lf-btn-primary lf-btn-found lf-deck-interactive"
              onPointerDown={(ev) => ev.stopPropagation()}
              onClick={() => (rowId ? onViewDetails(rowId) : onNotifyNoId?.())}
            >
              View details
            </button>
            <button
              type="button"
              className="lf-btn-ghost lf-deck-interactive"
              onPointerDown={(ev) => ev.stopPropagation()}
              onClick={() => {
                if (!hasVisibleReporterContact(item)) {
                  onNotifyNoContact?.();
                  return;
                }
                onContactReporter?.(item);
              }}
            >
              💬 Contact
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export default LostFoundReportCard;
