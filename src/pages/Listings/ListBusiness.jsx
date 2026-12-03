import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { StyledProfile } from "../Profile/styledComponent";
import { ListingForm } from "./ListingForm";
import { useRequireLogin } from "../../utils/hooks/useRequireLogin";
import { LISTING_TYPES, createListing, googlePlaceDetails, listingToForm, searchGooglePlaces, validateListing } from "../../utils/Functions/Listings/listingsApi";

/** /list-your-business — pick a type, optionally prefill from Google Maps, fill in, submit (starts unverified). */
export const ListBusiness = () => {
  const navigate = useNavigate();
  const currentUser = useRequireLogin();
  const [type, setType] = useState("");
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [google, setGoogle] = useState({ query: "", places: [], attribution: "", loading: false, picked: "" });

  const choose = (t) => {
    setType(t);
    setForm(listingToForm(t));
    setErrors({});
    setGoogle({ query: "", places: [], attribution: "", loading: false, picked: "" });
  };

  const findOnGoogle = async (e) => {
    e.preventDefault();
    if (google.query.trim().length < 2) return;
    setGoogle((g) => ({ ...g, loading: true }));
    try {
      const { places, attribution } = await searchGooglePlaces(google.query, type);
      setGoogle((g) => ({ ...g, places, attribution, loading: false }));
      if (!places.length) toast.info("No matching place on Google Maps — fill in the details below.");
    } catch (error) {
      toast.error(error.message);
      setGoogle((g) => ({ ...g, loading: false }));
    }
  };

  const applyPlace = async (place) => {
    if (place.alreadyListed?.length) {
      toast.info("This place is already listed on Milo.");
      return;
    }
    try {
      const details = await googlePlaceDetails(place.googlePlaceId, type);
      if (details.canCreate === false) {
        toast.info("This place is already listed on Milo.");
        return;
      }
      const draft = details.draft || {};
      const config = LISTING_TYPES[type];
      const prefilled = listingToForm(type, { ...draft, [config.nameField]: draft[config.nameField] || draft.name });
      setForm((current) => ({ ...current, ...Object.fromEntries(Object.entries(prefilled).filter(([, v]) => (Array.isArray(v) ? v.length : v !== "" && v !== undefined))), googlePlaceId: draft.googlePlaceId }));
      setGoogle((g) => ({ ...g, picked: place.name, places: [] }));
      toast.success("Details filled in from Google Maps — please check them.");
    } catch (error) {
      toast.error(error.message);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    const found = validateListing(type, form);
    setErrors(found);
    if (Object.keys(found).length) {
      toast.error("Please fix the highlighted fields.");
      return;
    }
    setSaving(true);
    try {
      await createListing(type, form);
      toast.success("Listing submitted! It will appear once the Milo team verifies it.");
      navigate("/my-listings");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <StyledProfile>
        <div className="pf-top">
          <Navbar />
          <div className="pf-banner">
            <h1>List your business</h1>
            <p>Reach pet parents near you on Milo — it's free.</p>
          </div>
        </div>
        <div className="pf-content">
          <section className="pf-section">
            <h2 style={{ marginTop: 0 }}>What do you offer?</h2>
            <div className="pf-presets" role="radiogroup" aria-label="Listing type" style={{ flexWrap: "wrap" }}>
              {Object.entries(LISTING_TYPES).map(([key, cfg]) => (
                <button key={key} type="button" role="radio" aria-checked={type === key} className={`pf-chip ${type === key ? "active" : ""}`} onClick={() => choose(key)}>
                  {cfg.label}
                </button>
              ))}
            </div>
          </section>

          {type && LISTING_TYPES[type].google ? (
            <section className="pf-section">
              <h3 className="pf-subhead" style={{ marginTop: 0 }}>Already on Google Maps?</h3>
              <form onSubmit={findOnGoogle} style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <input aria-label="Business name on Google Maps" style={{ flex: 1, border: "1px solid #d6dee8", borderRadius: 10, padding: "9px 11px" }} placeholder="Business name and area" value={google.query} onChange={(e) => setGoogle({ ...google, query: e.target.value })} />
                <button type="submit" className="pf-btn ghost" disabled={google.loading}>
                  {google.loading ? "Searching…" : "Find"}
                </button>
              </form>
              {google.picked ? <p className="pf-hint">Filled in from “{google.picked}”.</p> : null}
              {google.places.length ? (
                <ul style={{ listStyle: "none", padding: 0, margin: "10px 0 0" }}>
                  {google.places.map((p) => (
                    <li key={p.googlePlaceId} className="pf-card pf-address">
                      <div>
                        <h4 className="pf-address-title">{p.name}</h4>
                        <p className="pf-address-text">{p.address}</p>
                      </div>
                      <button type="button" className="pf-btn ghost" onClick={() => applyPlace(p)} disabled={Boolean(p.alreadyListed?.length)}>
                        {p.alreadyListed?.length ? "Already on Milo" : "Use this"}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              {google.attribution ? <p className="pf-hint">{google.attribution}</p> : null}
            </section>
          ) : null}

          {type && form ? (
            <form className="pf-section" onSubmit={submit} noValidate>
              <h2>Details</h2>
              <ListingForm type={type} form={form} onChange={setForm} errors={errors} currentUser={currentUser} />
              <div className="pf-actions">
                <button type="submit" className="pf-btn primary" disabled={saving}>
                  {saving ? "Submitting…" : "Submit listing"}
                </button>
              </div>
              <p className="pf-hint">New listings are reviewed by the Milo team before they are marked verified.</p>
            </form>
          ) : null}
        </div>
      </StyledProfile>
      <Footer />
    </>
  );
};

export default ListBusiness;
