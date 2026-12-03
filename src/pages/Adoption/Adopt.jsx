import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { StyledPlaceModal, StyledPlaces } from "../Places/styledComponent";
import { useRequireLogin } from "../../utils/hooks/useRequireLogin";
import { AdoptionUnavailableError, fetchAdoptablePets, requestAdoption } from "../../utils/Functions/Adoption/adoptionApi";
import { resolveS3Url } from "../../utils/Functions/Others/resolveS3Url";
import { SafeImage } from "../../components/SafeImage/SafeImage";

export const petPhotoUrl = (pet) => {
  const url = pet?.profilePhoto || (Array.isArray(pet?.photos) ? pet.photos.find((p) => p && p.url)?.url : "") || "";
  return url ? resolveS3Url(url) : "";
};

export const matchesPet = (pet, { text, petType }) => {
  if (petType && String(pet.petType || "").toLowerCase() !== petType.toLowerCase()) return false;
  const needle = String(text || "").trim().toLowerCase();
  if (!needle) return true;
  return [pet.name, pet.breed, pet.petType, pet.location?.city, pet.description, pet.info].some((v) => String(v || "").toLowerCase().includes(needle));
};

const RequestModal = ({ pet, onClose, onSent }) => {
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  useEffect(() => setMessage(""), [pet]);
  if (!pet || typeof document === "undefined") return null;
  const photo = petPhotoUrl(pet);
  const send = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      await requestAdoption(pet.uid, message);
      toast.success(`Request sent. ${pet.name || "The pet"}'s owner will get back to you.`);
      onSent(pet.uid);
      onClose();
    } catch (error) {
      toast[error instanceof AdoptionUnavailableError ? "info" : "error"](error instanceof AdoptionUnavailableError ? "Adoption requests are coming soon — please check back." : error.message);
    } finally {
      setSending(false);
    }
  };
  return createPortal(
    <StyledPlaceModal>
      <div className="pm-overlay" role="presentation" onClick={() => !sending && onClose()}>
        <div className="pm-content" role="dialog" aria-modal="true" aria-labelledby="adopt-title" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="pm-close" aria-label="Close" onClick={onClose} disabled={sending}>
            ×
          </button>
          <div className="pm-sub">{[pet.petType, pet.breed].filter(Boolean).join(" · ") || "Pet"}</div>
          <h2 id="adopt-title">Adopt {pet.name || "this pet"}</h2>
          <SafeImage className="pm-photo" src={photo} alt="" hideOnError />
          {pet.description || pet.info ? (
            <div className="pm-section">
              <p className="pm-row">{pet.description || pet.info}</p>
            </div>
          ) : null}
          <div className="pm-section">
            {pet.gender ? <p className="pm-row">Gender: {pet.gender}</p> : null}
            {pet.location?.city ? <p className="pm-row">Lives in {pet.location.city}</p> : null}
          </div>
          <form className="pm-section" onSubmit={send}>
            <h3>Tell the owner about you</h3>
            <textarea
              aria-label="Message to the owner"
              rows={4}
              maxLength={1000}
              style={{ width: "100%", border: "1px solid #d6dee8", borderRadius: 10, padding: 10, fontFamily: "inherit", fontWeight: 600 }}
              placeholder="Your home, other pets, experience…"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
            <button type="submit" disabled={sending} style={{ marginTop: 10, border: "none", borderRadius: 10, padding: "9px 16px", fontWeight: 800, background: "#0066ba", color: "white", cursor: "pointer" }}>
              {sending ? "Sending…" : "Send adoption request"}
            </button>
          </form>
        </div>
      </div>
    </StyledPlaceModal>,
    document.body
  );
};

/** /adopt — pets other users listed for adoption. */
export const Adopt = () => {
  const navigate = useNavigate();
  const currentUser = useRequireLogin();
  const [pets, setPets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ text: "", petType: "" });
  const [selected, setSelected] = useState(null);
  const [requested, setRequested] = useState(() => new Set());

  useEffect(() => {
    if (!currentUser) return;
    fetchAdoptablePets()
      .then(setPets)
      .catch(() => toast.error("We couldn't load pets for adoption."))
      .finally(() => setLoading(false));
  }, [currentUser]);

  const types = useMemo(() => [...new Set(pets.map((p) => String(p.petType || "").trim()).filter(Boolean))].sort(), [pets]);
  const visible = useMemo(() => pets.filter((p) => matchesPet(p, filters)), [pets, filters]);

  return (
    <>
      <StyledPlaces>
        <div className="pl-top">
          <Navbar />
          <div className="pl-banner">
            <h1>Adopt a pet</h1>
            <p>Pets looking for a loving home.</p>
          </div>
        </div>
        <div className="pl-content">
          <div className="pl-filters" style={{ "--pl-filter-cols": "2fr 1fr auto" }}>
            <label htmlFor="ad-text">
              Search
              <input id="ad-text" value={filters.text} placeholder="Name, breed, city…" onChange={(e) => setFilters({ ...filters, text: e.target.value })} />
            </label>
            <label htmlFor="ad-type">
              Pet type
              <select id="ad-type" value={filters.petType} onChange={(e) => setFilters({ ...filters, petType: e.target.value })}>
                <option value="">Any</option>
                {types.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="pl-btn" onClick={() => navigate("/adoption-requests")}>
              My adoption requests
            </button>
          </div>
          {loading ? (
            <div className="pl-empty">Loading…</div>
          ) : visible.length === 0 ? (
            <div className="pl-empty">No pets are listed for adoption right now.</div>
          ) : (
            <div className="pl-grid">
              {visible.map((pet) => {
                const photo = petPhotoUrl(pet);
                return (
                  <button type="button" className="pl-card" key={pet.uid} onClick={() => setSelected(pet)}>
                    <SafeImage className="pl-photo" src={photo} alt="" />
                    <div className="pl-body">
                      <span className="pl-type">{pet.petType || "Pet"}</span>
                      <h3 className="pl-name">{pet.name || "Unnamed"}</h3>
                      <span className="pl-meta">{[pet.breed, pet.location?.city].filter(Boolean).join(" · ")}</span>
                      {requested.has(pet.uid) ? <span className="pl-badge pending">Request sent</span> : null}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </StyledPlaces>
      <RequestModal pet={selected} onClose={() => setSelected(null)} onSent={(uid) => setRequested((prev) => new Set(prev).add(uid))} />
      <Footer />
    </>
  );
};

export default Adopt;
