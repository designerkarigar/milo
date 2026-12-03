import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import VetDetailModal from "../../components/VetDetailModal";
import CrecheDetailModal from "../../components/CrecheDetailModal";
import { StyledPlaces } from "../Places/styledComponent";
import { ProviderDetailModal } from "../Directory/ProviderDetailModal";
import { NgoModal } from "../Directory/NgoDirectory";
import { useRequireLogin } from "../../utils/hooks/useRequireLogin";
import { MIN_QUERY_LENGTH, PET_ENTITY_TYPE, SEARCH_TYPES, fetchListingForHit, groupResults, searchAll } from "../../utils/Functions/Search/searchApi";
import { normalizeProvider } from "../../utils/Functions/services/servicesApi";
import { normalizeNgo } from "../../utils/Functions/ngo/ngoDirectoryApi";
import { resolveS3Url } from "../../utils/Functions/Others/resolveS3Url";
import { SafeImage } from "../../components/SafeImage/SafeImage";

const hitPhoto = (hit) => {
  const url = typeof hit.profilePhoto === "string" ? hit.profilePhoto : hit.profilePhoto?.url || (Array.isArray(hit.photos) ? hit.photos.find((p) => p && p.url && !p.isIdProof)?.url : "");
  return url ? resolveS3Url(url) : "";
};

const OPENABLE_TYPES = ["vets", "creches", "services", "ngo", PET_ENTITY_TYPE];

/** /search?q= — one search box across vets, day cares, pet services, NGOs, activists, shops and pets. */
export const Search = () => {
  const currentUser = useRequireLogin();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const query = params.get("q") || "";
  const [text, setText] = useState(query);
  const [type, setType] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [opening, setOpening] = useState("");
  const [open, setOpen] = useState(null); // { entityType, record }

  useEffect(() => setText(query), [query]);

  useEffect(() => {
    if (!currentUser || query.trim().length < MIN_QUERY_LENGTH) {
      setResults([]);
      return undefined;
    }
    let active = true;
    setLoading(true);
    searchAll(query, type)
      .then((r) => active && setResults(r))
      .catch(() => active && toast.error("Search isn't available right now."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [currentUser, query, type]);

  const groups = useMemo(() => groupResults(results), [results]);

  const submit = (e) => {
    e.preventDefault();
    const q = text.trim();
    if (q.length < MIN_QUERY_LENGTH) {
      toast.info(`Type at least ${MIN_QUERY_LENGTH} characters.`);
      return;
    }
    setParams({ q });
  };

  const openHit = async (hit) => {
    if (!OPENABLE_TYPES.includes(hit.entityType)) return;
    if (hit.entityType === PET_ENTITY_TYPE) {
      navigate(`/pet/${encodeURIComponent(hit.uid)}`, { state: { readOnly: true, source: "search" } });
      return;
    }
    setOpening(hit.uid);
    try {
      const record = await fetchListingForHit(hit);
      if (!record) {
        toast.info("This listing is no longer available.");
        return;
      }
      // Normalize once here: the modals reset their forms when their prop identity changes.
      const view = hit.entityType === "services" ? normalizeProvider(record) : hit.entityType === "ngo" ? normalizeNgo(record) : record;
      if (!view) {
        toast.info("This listing is no longer available.");
        return;
      }
      setOpen({ entityType: hit.entityType, record: view });
    } catch {
      toast.error("We couldn't open this listing.");
    } finally {
      setOpening("");
    }
  };

  return (
    <>
      <StyledPlaces>
        <div className="pl-top">
          <Navbar />
          <div className="pl-banner">
            <h1>Search Milo</h1>
            <p>Vets, day cares, groomers, walkers, NGOs, pets and more.</p>
          </div>
        </div>
        <div className="pl-content">
          <form className="pl-filters" style={{ "--pl-filter-cols": "3fr 1fr auto" }} onSubmit={submit} role="search">
            <label htmlFor="srch-q">
              Search
              <input id="srch-q" value={text} placeholder="e.g. dog trainer, vaccination, labrador, Noida" onChange={(e) => setText(e.target.value)} />
            </label>
            <label htmlFor="srch-type">
              Type
              <select id="srch-type" value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">Everything</option>
                {SEARCH_TYPES.map((t) => (
                  <option key={t.entityType} value={t.entityType}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="pl-btn primary">
              Search
            </button>
          </form>

          {!query ? (
            <div className="pl-empty">What are you looking for?</div>
          ) : loading ? (
            <div className="pl-empty">Searching…</div>
          ) : groups.length === 0 ? (
            <div className="pl-empty">No results for “{query}”. Try a simpler word or check the spelling.</div>
          ) : (
            groups.map((group) => (
              <section key={group.entityType} aria-label={group.label} style={{ marginTop: 22 }}>
                <h2 style={{ margin: "0 0 4px", fontSize: "1.2rem" }}>
                  {group.label} <span className="pl-meta">({group.items.length})</span>
                </h2>
                <div className="pl-grid" style={{ marginTop: 8 }}>
                  {group.items.map((hit) => {
                    const photo = hitPhoto(hit);
                    const openable = OPENABLE_TYPES.includes(hit.entityType);
                    return (
                      <button type="button" className="pl-card" key={`${hit.entityType}:${hit.uid}`} onClick={() => openHit(hit)} disabled={!openable || opening === hit.uid} style={openable ? undefined : { cursor: "default" }}>
                        <SafeImage className="pl-photo" src={photo} alt="" />
                        <div className="pl-body">
                          <span className="pl-type">{group.label}</span>
                          <h3 className="pl-name">{hit.name || "Unnamed"}</h3>
                          <span className="pl-meta">{[hit.city, hit.state].filter(Boolean).join(", ")}</span>
                          {Array.isArray(hit.tags) && hit.tags.length ? <span className="pl-meta">{hit.tags.slice(0, 3).join(" · ")}</span> : null}
                          {opening === hit.uid ? <span className="pl-meta">Opening…</span> : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>
      </StyledPlaces>

      <VetDetailModal vet={open?.entityType === "vets" ? open.record : null} isOpen={open?.entityType === "vets"} onClose={() => setOpen(null)} />
      <CrecheDetailModal creche={open?.entityType === "creches" ? open.record : null} isOpen={open?.entityType === "creches"} onClose={() => setOpen(null)} />
      <ProviderDetailModal provider={open?.entityType === "services" ? open.record : null} onClose={() => setOpen(null)} />
      <NgoModal ngo={open?.entityType === "ngo" ? open.record : null} onClose={() => setOpen(null)} />
      <Footer />
    </>
  );
};

export default Search;
