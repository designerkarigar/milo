import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { StyledPlaces } from "./styledComponent";
import { PlaceDetailModal } from "./PlaceDetailModal";
import { useRequireLogin } from "../../utils/hooks/useRequireLogin";
import { SafeImage } from "../../components/SafeImage/SafeImage";
import {
  PET_POLICY_LABELS,
  PLACE_TYPE_LABELS,
  fetchPlaces,
  labelOf,
  matchesPlaceText,
  mergePlaces,
  placePhoto,
  searchPlaces,
} from "../../utils/Functions/places/placesApi";
import { getCurrentCoordinates } from "../../utils/Functions/Others/getCurrentCoordinates";
import { resolveS3Url } from "../../utils/Functions/Others/resolveS3Url";

const PAGE_SIZE = 24;
const EMPTY = { text: "", placeType: "", petPolicy: "", city: "" };
const NEAR_ME_RADIUS_M = 10000;

/** /places — pet-friendly venues directory (signed-in: the directory API requires a token). */
export const Places = () => {
  const currentUser = useRequireLogin();
  const [form, setForm] = useState(EMPTY);
  const [applied, setApplied] = useState(EMPTY);
  const [coords, setCoords] = useState(null);
  const [pageNo, setPageNo] = useState(0);
  const [rows, setRows] = useState([]);
  const [directoryCount, setDirectoryCount] = useState(0); // page size check must ignore merged search hits
  const [loading, setLoading] = useState(true);
  const [locating, setLocating] = useState(false);
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const filters = { placeType: applied.placeType, petPolicy: applied.petPolicy, city: applied.city, pageNo, pageSize: PAGE_SIZE };
      if (coords) Object.assign(filters, { lat: coords.lat, long: coords.long, radius: NEAR_ME_RADIUS_M });
      const useSearch = applied.text.trim().length >= 2 && pageNo === 0;
      const [directory, hits] = await Promise.all([
        fetchPlaces(filters),
        useSearch ? searchPlaces({ query: applied.text, placeType: applied.placeType, petPolicy: applied.petPolicy, ...(coords || {}) }).catch(() => []) : [],
      ]);
      setDirectoryCount(directory.length);
      setRows(mergePlaces(directory, hits));
    } catch {
      toast.error("We couldn't load places.");
      setDirectoryCount(0);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [applied, coords, pageNo]);

  useEffect(() => {
    if (currentUser) load();
  }, [currentUser, load]);

  const visible = useMemo(() => rows.filter((p) => matchesPlaceText(p, applied.text)), [rows, applied.text]);

  const submit = (e) => {
    e.preventDefault();
    setPageNo(0);
    setApplied(form);
  };

  const reset = () => {
    setForm(EMPTY);
    setApplied(EMPTY);
    setCoords(null);
    setPageNo(0);
  };

  const toggleNearMe = async () => {
    if (coords) {
      setCoords(null);
      setPageNo(0);
      return;
    }
    setLocating(true);
    try {
      setCoords(await getCurrentCoordinates());
      setPageNo(0);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLocating(false);
    }
  };

  return (
    <>
      <StyledPlaces>
        <div className="pl-top">
          <Navbar />
          <div className="pl-banner">
            <h1>Pet-friendly places</h1>
            <p>Cafés, parks, stores and stays where your pet is welcome.</p>
          </div>
        </div>
        <div className="pl-content">
          <form className="pl-filters" onSubmit={submit}>
            <label htmlFor="pl-text">
              Search
              <input id="pl-text" value={form.text} placeholder="Name, area, type…" onChange={(e) => setForm({ ...form, text: e.target.value })} />
            </label>
            <label htmlFor="pl-type">
              Type
              <select id="pl-type" value={form.placeType} onChange={(e) => setForm({ ...form, placeType: e.target.value })}>
                <option value="">Any</option>
                {Object.entries(PLACE_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="pl-policy">
              Pet policy
              <select id="pl-policy" value={form.petPolicy} onChange={(e) => setForm({ ...form, petPolicy: e.target.value })}>
                <option value="">Any</option>
                {Object.entries(PET_POLICY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="pl-city">
              City
              <input id="pl-city" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </label>
            <button type="submit" className="pl-btn primary">
              Search
            </button>
          </form>
          <div className="pl-row">
            <button type="button" className="pl-btn" onClick={toggleNearMe} disabled={locating} aria-pressed={Boolean(coords)}>
              {locating ? "Locating…" : coords ? "✓ Near me (10 km)" : "Near me"}
            </button>
            <button type="button" className="pl-btn" onClick={reset}>
              Clear
            </button>
          </div>

          {loading ? (
            <div className="pl-empty">Loading…</div>
          ) : visible.length === 0 ? (
            <div className="pl-empty">No places match yet. Try a wider search.</div>
          ) : (
            <div className="pl-grid">
              {visible.map((place) => {
                const photo = placePhoto(place);
                return (
                  <button type="button" className="pl-card" key={place.uid} onClick={() => setSelected(place)}>
                    <SafeImage className="pl-photo" src={resolveS3Url(photo)} alt="" />
                    <div className="pl-body">
                      <span className="pl-type">{labelOf(PLACE_TYPE_LABELS, place.placeType)}</span>
                      <h3 className="pl-name">{place.name || "Unnamed place"}</h3>
                      <span className="pl-meta">{[place.location?.city, place.location?.state].filter(Boolean).join(", ")}</span>
                      {place.petPolicy ? <span className="pl-meta">{labelOf(PET_POLICY_LABELS, place.petPolicy)}</span> : null}
                      {place.status === "PENDING_REVIEW" ? <span className="pl-badge pending">Awaiting review</span> : null}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {!loading && (pageNo > 0 || directoryCount >= PAGE_SIZE) ? (
            <div className="pl-pager">
              <button type="button" className="pl-btn" disabled={pageNo === 0} onClick={() => setPageNo((p) => Math.max(0, p - 1))}>
                Previous
              </button>
              <button type="button" className="pl-btn" disabled={directoryCount < PAGE_SIZE} onClick={() => setPageNo((p) => p + 1)}>
                Next
              </button>
            </div>
          ) : null}
        </div>
      </StyledPlaces>
      <PlaceDetailModal place={selected} onClose={() => setSelected(null)} />
      <Footer />
    </>
  );
};

export default Places;
