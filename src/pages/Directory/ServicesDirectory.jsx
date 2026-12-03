import React, { useEffect, useMemo, useState } from "react";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { StyledPlaces } from "../Places/styledComponent";
import { ProviderDetailModal } from "./ProviderDetailModal";
import { useRequireLogin } from "../../utils/hooks/useRequireLogin";
import { SERVICE_CATEGORIES, fetchServiceProviders } from "../../utils/Functions/services/servicesApi";
import { resolveS3Url } from "../../utils/Functions/Others/resolveS3Url";
import { SafeImage } from "../../components/SafeImage/SafeImage";

/** Text match on name, category, city, skills. */
export const matchesProvider = (p, { category, city, text }) => {
  if (category && p.category !== category) return false;
  if (city && !p.city.toLowerCase().includes(city.trim().toLowerCase())) return false;
  const needle = String(text || "").trim().toLowerCase();
  if (!needle) return true;
  return [p.name, p.category, p.city, p.about, ...p.skills].some((v) => String(v || "").toLowerCase().includes(needle));
};

/** /services — grooming vans, dog walkers and trainers (signed-in). */
export const ServicesDirectory = () => {
  const currentUser = useRequireLogin();
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({ category: "", city: "", text: "" });
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    if (!currentUser) return;
    fetchServiceProviders()
      .then(setProviders)
      .catch(() => setError("We couldn't load service providers."))
      .finally(() => setLoading(false));
  }, [currentUser]);

  const categories = useMemo(() => {
    const extra = providers.map((p) => p.category).filter((c) => !SERVICE_CATEGORIES.includes(c));
    return [...SERVICE_CATEGORIES, ...new Set(extra)];
  }, [providers]);

  const visible = useMemo(
    () => providers.filter((p) => matchesProvider(p, filters)).sort((a, b) => Number(b.verified) - Number(a.verified) || a.name.localeCompare(b.name)),
    [providers, filters]
  );

  return (
    <>
      <StyledPlaces>
        <div className="pl-top">
          <Navbar />
          <div className="pl-banner">
            <h1>Pet services</h1>
            <p>Groomers on wheels, dog walkers and trainers near you.</p>
          </div>
        </div>
        <div className="pl-content">
          <div className="pl-filters" style={{ "--pl-filter-cols": "2fr 1fr 1fr" }}>
            <label htmlFor="svc-text">
              Search
              <input id="svc-text" value={filters.text} placeholder="Name, skill…" onChange={(e) => setFilters({ ...filters, text: e.target.value })} />
            </label>
            <label htmlFor="svc-cat">
              Service
              <select id="svc-cat" value={filters.category} onChange={(e) => setFilters({ ...filters, category: e.target.value })}>
                <option value="">All services</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="svc-city">
              City
              <input id="svc-city" value={filters.city} onChange={(e) => setFilters({ ...filters, city: e.target.value })} />
            </label>
          </div>

          {loading ? (
            <div className="pl-empty">Loading…</div>
          ) : error ? (
            <div className="pl-empty">{error}</div>
          ) : visible.length === 0 ? (
            <div className="pl-empty">No providers match. Try another service or city.</div>
          ) : (
            <div className="pl-grid">
              {visible.map((p) => (
                <button type="button" className="pl-card" key={p.uid} onClick={() => setSelected(p)}>
                  <SafeImage className="pl-photo" src={resolveS3Url(p.photo)} alt="" />
                  <div className="pl-body">
                    <span className="pl-type">{p.category}</span>
                    <h3 className="pl-name">{p.name}</h3>
                    <span className="pl-meta">{[p.city, p.experienceYears ? `${p.experienceYears} yrs exp.` : ""].filter(Boolean).join(" · ")}</span>
                    {p.verified ? <span className="pl-badge">✓ Verified</span> : null}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </StyledPlaces>
      <ProviderDetailModal provider={selected} onClose={() => setSelected(null)} />
      <Footer />
    </>
  );
};

export default ServicesDirectory;
