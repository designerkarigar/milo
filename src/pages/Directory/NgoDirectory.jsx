import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { LoginModal } from "../../components/LoginModal";
import EntityReviews from "../../components/EntityReviews";
import { StyledPlaceModal, StyledPlaces } from "../Places/styledComponent";
import { fetchNgos, toSafeUrl } from "../../utils/Functions/ngo/ngoDirectoryApi";
import { resolveS3Url } from "../../utils/Functions/Others/resolveS3Url";
import { SafeImage } from "../../components/SafeImage/SafeImage";

export const matchesNgo = (n, { text, city, animal }) => {
  if (city && !n.city.toLowerCase().includes(city.trim().toLowerCase())) return false;
  if (animal && !n.animals.some((a) => a.toLowerCase() === animal.toLowerCase())) return false;
  const needle = String(text || "").trim().toLowerCase();
  if (!needle) return true;
  return [n.name, n.about, n.city, ...n.services, ...n.animals].some((v) => String(v || "").toLowerCase().includes(needle));
};

export const NgoModal = ({ ngo, onClose, onLoginRequired }) => {
  useEffect(() => {
    if (!ngo) return undefined;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ngo, onClose]);
  if (!ngo || typeof document === "undefined") return null;
  const website = toSafeUrl(ngo.website);
  const address = [ngo.location.address, ngo.location.city, ngo.location.state, ngo.location.zip, ngo.location.country].filter(Boolean).join(", ");
  const chips = (title, items) =>
    items.length ? (
      <div className="pm-section">
        <h3>{title}</h3>
        <div className="pm-chips">
          {items.map((i) => (
            <span key={i} className="pm-chip">
              {i}
            </span>
          ))}
        </div>
      </div>
    ) : null;
  return createPortal(
    <StyledPlaceModal>
      <div className="pm-overlay" role="presentation" onClick={onClose}>
        <div className="pm-content" role="dialog" aria-modal="true" aria-labelledby="ngo-title" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="pm-close" aria-label="Close" onClick={onClose}>
            ×
          </button>
          <div className="pm-sub">NGO{ngo.verified ? " · ✓ Verified" : ""}</div>
          <h2 id="ngo-title">{ngo.name}</h2>
          <SafeImage className="pm-photo" src={resolveS3Url(ngo.photo)} alt="" hideOnError />
          {ngo.about ? (
            <div className="pm-section">
              <p className="pm-row">{ngo.about}</p>
            </div>
          ) : null}
          {chips("What they do", ngo.services)}
          {chips("Animals rescued", ngo.animals)}
          {chips("Initiatives", ngo.initiatives)}
          <div className="pm-section">
            <h3>Contact</h3>
            {ngo.contactPerson ? <p className="pm-row">Contact person: {ngo.contactPerson}</p> : null}
            {ngo.phone ? <p className="pm-row">Phone: {ngo.phone}</p> : null}
            {ngo.email ? <p className="pm-row">Email: {ngo.email}</p> : null}
            {ngo.emergencyHelpline ? <p className="pm-row">Emergency helpline available</p> : null}
            {address ? <p className="pm-row">{address}</p> : null}
            {website ? (
              <p className="pm-row">
                <a href={website} target="_blank" rel="noopener noreferrer">
                  Website
                </a>
              </p>
            ) : null}
          </div>
          {ngo.acceptsDonations ? (
            <div className="pm-section">
              <h3>Donate</h3>
              <p className="pm-row">This NGO accepts donations{ngo.payments.length ? ` (${ngo.payments.join(", ")})` : ""}. Contact them to give.</p>
            </div>
          ) : null}
          {ngo.adoptionProcess ? (
            <div className="pm-section">
              <h3>Adoption</h3>
              <p className="pm-row">{ngo.adoptionProcess}</p>
            </div>
          ) : null}
          <div className="pm-section">
            <EntityReviews serviceType="ngo" serviceUID={ngo.uid} onLoginRequired={onLoginRequired} />
          </div>
        </div>
      </div>
    </StyledPlaceModal>,
    document.body
  );
};

/** /ngos — public NGO directory. */
export const NgoDirectory = () => {
  const [ngos, setNgos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({ text: "", city: "", animal: "" });
  const [selected, setSelected] = useState(null);
  const [loginOpen, setLoginOpen] = useState(false);

  useEffect(() => {
    fetchNgos()
      .then(setNgos)
      .catch(() => setError("We couldn't load NGOs."))
      .finally(() => setLoading(false));
  }, []);

  const animals = useMemo(() => [...new Set(ngos.flatMap((n) => n.animals))].sort(), [ngos]);
  const visible = useMemo(() => ngos.filter((n) => matchesNgo(n, filters)).sort((a, b) => Number(b.verified) - Number(a.verified) || a.name.localeCompare(b.name)), [ngos, filters]);

  return (
    <>
      <StyledPlaces>
        <div className="pl-top">
          <Navbar />
          <div className="pl-banner">
            <h1>Animal welfare NGOs</h1>
            <p>Rescue, adoption and care organisations you can support.</p>
          </div>
        </div>
        <div className="pl-content">
          <div className="pl-filters" style={{ "--pl-filter-cols": "2fr 1fr 1fr" }}>
            <label htmlFor="ngo-text">
              Search
              <input id="ngo-text" value={filters.text} placeholder="Name, service…" onChange={(e) => setFilters({ ...filters, text: e.target.value })} />
            </label>
            <label htmlFor="ngo-city">
              City
              <input id="ngo-city" value={filters.city} onChange={(e) => setFilters({ ...filters, city: e.target.value })} />
            </label>
            <label htmlFor="ngo-animal">
              Animals
              <select id="ngo-animal" value={filters.animal} onChange={(e) => setFilters({ ...filters, animal: e.target.value })}>
                <option value="">Any</option>
                {animals.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {loading ? (
            <div className="pl-empty">Loading…</div>
          ) : error ? (
            <div className="pl-empty">{error}</div>
          ) : visible.length === 0 ? (
            <div className="pl-empty">No NGOs match.</div>
          ) : (
            <div className="pl-grid">
              {visible.map((n) => (
                <button type="button" className="pl-card" key={n.uid} onClick={() => setSelected(n)}>
                  <SafeImage className="pl-photo" src={resolveS3Url(n.photo)} alt="" />
                  <div className="pl-body">
                    <span className="pl-type">NGO</span>
                    <h3 className="pl-name">{n.name}</h3>
                    <span className="pl-meta">{[n.city, n.animals.join(", ")].filter(Boolean).join(" · ")}</span>
                    {n.verified ? <span className="pl-badge">✓ Verified</span> : null}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </StyledPlaces>
      <NgoModal
        ngo={selected}
        onClose={() => setSelected(null)}
        onLoginRequired={() => {
          setSelected(null);
          setLoginOpen(true);
        }}
      />
      <LoginModal isOpen={loginOpen} onClose={() => setLoginOpen(false)} />
      <Footer />
    </>
  );
};

export default NgoDirectory;
