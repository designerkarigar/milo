import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { LoginModal } from "../../components/LoginModal";
import { useAuth } from "../../contexts/AuthContext";
import { StyledPlaceModal, StyledPlaces } from "../Places/styledComponent";
import { fetchActivists, matchesActivist } from "../../utils/Functions/activists/activistsDirectoryApi";
import { isMissingGatewayRoute } from "../../utils/Functions/Api/apiClient";
import { resolveS3Url } from "../../utils/Functions/Others/resolveS3Url";
import { SafeImage } from "../../components/SafeImage/SafeImage";

const Chips = ({ title, items }) =>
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

const ActivistModal = ({ activist, signedIn, onClose, onLoginRequired }) => {
  useEffect(() => {
    if (!activist) return undefined;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activist, onClose]);
  if (!activist || typeof document === "undefined") return null;
  return createPortal(
    <StyledPlaceModal>
      <div className="pm-overlay" role="presentation" onClick={onClose}>
        <div className="pm-content" role="dialog" aria-modal="true" aria-labelledby="activist-title" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="pm-close" aria-label="Close" onClick={onClose}>
            ×
          </button>
          <div className="pm-sub">Rescue activist · ✓ Verified{activist.city ? ` · ${activist.city}` : ""}</div>
          <h2 id="activist-title">{activist.name}</h2>
          <SafeImage className="pm-photo" src={resolveS3Url(activist.photo)} alt="" hideOnError />
          {activist.about ? (
            <div className="pm-section">
              <p className="pm-row">{activist.about}</p>
            </div>
          ) : null}
          <Chips title="Animals" items={activist.animals} />
          <Chips title="Skills" items={activist.skills} />
          <Chips title="Available" items={activist.availability} />
          {activist.experience ? (
            <div className="pm-section">
              <h3>Rescue experience</h3>
              <p className="pm-row">{activist.experience}</p>
            </div>
          ) : null}
          <div className="pm-section">
            <h3>Contact</h3>
            {activist.emergency ? <p className="pm-row">Responds to emergencies</p> : null}
            {activist.transport.length ? <p className="pm-row">Gets around by: {activist.transport.join(", ")}</p> : null}
            {signedIn ? (
              <>
                {activist.phone ? <p className="pm-row">Phone: <a href={`tel:${activist.phone}`}>{activist.phone}</a></p> : null}
                {activist.email ? <p className="pm-row">Email: <a href={`mailto:${activist.email}`}>{activist.email}</a></p> : null}
                {!activist.phone && !activist.email ? <p className="pm-row">No contact details shared.</p> : null}
              </>
            ) : (
              <p className="pm-row">
                <button type="button" className="pl-link" onClick={onLoginRequired}>
                  Sign in
                </button>{" "}
                to see contact details.
              </p>
            )}
          </div>
        </div>
      </div>
    </StyledPlaceModal>,
    document.body
  );
};

/** /activists — verified rescue activists. Contact details only for signed-in members. */
export const ActivistsDirectory = () => {
  const { currentUser } = useAuth();
  const signedIn = Boolean(currentUser);
  const [activists, setActivists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({ text: "", city: "", animal: "" });
  const [selected, setSelected] = useState(null);
  const [loginOpen, setLoginOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    fetchActivists({ signedIn })
      .then((rows) => active && setActivists(rows))
      .catch((err) => {
        if (!active) return;
        setError(
          !signedIn && isMissingGatewayRoute(err)
            ? "Sign in to browse rescue activists."
            : "We couldn't load rescue activists."
        );
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [signedIn]);

  const animals = useMemo(() => [...new Set(activists.flatMap((a) => a.animals))].sort(), [activists]);
  const visible = useMemo(
    () => activists.filter((a) => matchesActivist(a, filters)).sort((a, b) => a.name.localeCompare(b.name)),
    [activists, filters]
  );

  return (
    <>
      <StyledPlaces>
        <div className="pl-top">
          <Navbar />
          <div className="pl-banner">
            <h1>Rescue activists</h1>
            <p>Verified volunteers who rescue and care for animals near you.</p>
          </div>
        </div>
        <div className="pl-content">
          <div className="pl-filters" style={{ "--pl-filter-cols": "2fr 1fr 1fr" }}>
            <label htmlFor="act-text">
              Search
              <input id="act-text" value={filters.text} placeholder="Name, skill…" onChange={(e) => setFilters({ ...filters, text: e.target.value })} />
            </label>
            <label htmlFor="act-city">
              City
              <input id="act-city" value={filters.city} onChange={(e) => setFilters({ ...filters, city: e.target.value })} />
            </label>
            <label htmlFor="act-animal">
              Animals
              <select id="act-animal" value={filters.animal} onChange={(e) => setFilters({ ...filters, animal: e.target.value })}>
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
            <div className="pl-empty">
              {error}
              {!signedIn ? (
                <>
                  {" "}
                  <button type="button" className="pl-link" onClick={() => setLoginOpen(true)}>
                    Sign in
                  </button>
                </>
              ) : null}
            </div>
          ) : visible.length === 0 ? (
            <div className="pl-empty">{activists.length ? "No activists match." : "No verified activists yet."}</div>
          ) : (
            <div className="pl-grid">
              {visible.map((a) => (
                <button type="button" className="pl-card" key={a.uid} onClick={() => setSelected(a)}>
                  <SafeImage className="pl-photo" src={resolveS3Url(a.photo)} alt="" />
                  <div className="pl-body">
                    <span className="pl-type">Activist</span>
                    <h3 className="pl-name">{a.name}</h3>
                    <span className="pl-meta">{[a.city, a.animals.join(", ")].filter(Boolean).join(" · ")}</span>
                    {a.emergency ? <span className="pl-badge">Emergency responder</span> : null}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </StyledPlaces>
      <ActivistModal
        activist={selected}
        signedIn={signedIn}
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

export default ActivistsDirectory;
