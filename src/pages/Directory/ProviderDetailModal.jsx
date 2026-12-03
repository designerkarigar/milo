import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "react-toastify";
import { StyledPlaceModal } from "../Places/styledComponent";
import EntityReviews from "../../components/EntityReviews";
import { createServiceBooking } from "../../utils/Functions/services/servicesApi";
import { resolveS3Url } from "../../utils/Functions/Others/resolveS3Url";
import { SafeImage } from "../../components/SafeImage/SafeImage";

const TIMES = ["08:00", "10:00", "12:00", "14:00", "16:00", "18:00"];
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Service provider details, reviews, and a booking request form. */
export const ProviderDetailModal = ({ provider, onClose }) => {
  const [form, setForm] = useState({ date: "", time: "", notes: "" });
  const [sending, setSending] = useState(false);

  useEffect(() => {
    setForm({ date: "", time: "", notes: "" });
  }, [provider]);

  useEffect(() => {
    if (!provider) return undefined;
    const onKey = (e) => e.key === "Escape" && !sending && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [provider, onClose, sending]);

  if (!provider || typeof document === "undefined") return null;

  const book = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      await createServiceBooking(provider, form);
      toast.success("Booking request sent. The provider will confirm — see My Bookings.");
      onClose();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSending(false);
    }
  };

  const chips = (title, items) =>
    items.length ? (
      <div className="pm-section">
        <h3>{title}</h3>
        <div className="pm-chips">
          {items.map((item) => (
            <span key={item} className="pm-chip">
              {item}
            </span>
          ))}
        </div>
      </div>
    ) : null;

  return createPortal(
    <StyledPlaceModal>
      <div className="pm-overlay" role="presentation" onClick={() => !sending && onClose()}>
        <div className="pm-content" role="dialog" aria-modal="true" aria-labelledby="prov-title" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="pm-close" aria-label="Close" onClick={onClose} disabled={sending}>
            ×
          </button>
          <div className="pm-sub">
            {provider.category}
            {provider.verified ? " · ✓ Verified" : ""}
          </div>
          <h2 id="prov-title">{provider.name}</h2>
          <SafeImage className="pm-photo" src={resolveS3Url(provider.photo)} alt="" hideOnError />
          {provider.about ? (
            <div className="pm-section">
              <p className="pm-row">{provider.about}</p>
            </div>
          ) : null}
          <div className="pm-section">
            <h3>Details</h3>
            {provider.experienceYears ? <p className="pm-row">{provider.experienceYears} years of experience</p> : null}
            {provider.city ? <p className="pm-row">Based in {provider.city}</p> : null}
            {provider.homeService ? <p className="pm-row">Comes to your home</p> : null}
            {provider.phone ? <p className="pm-row">Phone: {provider.phone}</p> : null}
            {provider.email ? <p className="pm-row">Email: {provider.email}</p> : null}
          </div>
          {chips("Services", provider.skills)}
          {chips("Pet sizes", provider.petSizes)}
          {chips("Available days", provider.days)}
          {chips("Time slots", provider.slots)}
          {chips("Languages", provider.languages)}

          <form className="pm-section" onSubmit={book} aria-label="Request a booking">
            <h3>Request a booking</h3>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontWeight: 700 }} htmlFor="prov-date">
                Date
                <input id="prov-date" type="date" min={todayIso()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontWeight: 700 }} htmlFor="prov-time">
                Time
                <select id="prov-time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} required>
                  <option value="">Choose…</option>
                  {TIMES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label style={{ gridColumn: "1 / -1", display: "flex", flexDirection: "column", gap: 4, fontWeight: 700 }} htmlFor="prov-notes">
                Notes for the provider (optional)
                <textarea id="prov-notes" rows={2} maxLength={500} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </label>
            </div>
            <p className="pm-row" style={{ color: "#64748b", fontSize: "0.85rem" }}>
              The provider confirms the price and time before the booking is final.
            </p>
            <button type="submit" className="pl-btn primary" disabled={sending || !form.date || !form.time} style={{ border: "none", borderRadius: 10, padding: "9px 16px", fontWeight: 800, background: "#0066ba", color: "white", cursor: "pointer" }}>
              {sending ? "Sending…" : "Send booking request"}
            </button>
          </form>

          <div className="pm-section">
            <EntityReviews serviceType="services" serviceUID={provider.uid} />
          </div>
        </div>
      </div>
    </StyledPlaceModal>,
    document.body
  );
};

export default ProviderDetailModal;
