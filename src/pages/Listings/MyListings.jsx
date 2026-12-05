import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { StyledProfile } from "../Profile/styledComponent";
import { ListingForm } from "./ListingForm";
import { ListingReviews } from "./ListingReviews";
import { useRequireLogin } from "../../utils/hooks/useRequireLogin";
import { LISTING_TYPES, deleteListing, fetchMyListings, listingName, listingStatus, listingToForm, updateListing, validateListing } from "../../utils/Functions/Listings/listingsApi";

/** /my-listings — the signed-in user's business listings: status, edit, remove. */
export const MyListings = () => {
  const navigate = useNavigate();
  const currentUser = useRequireLogin();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null); // { type, uid, form }
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState("");

  // `silent`: refresh after an action — keep the current list on screen instead of "Loading…".
  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      setItems(await fetchMyListings());
    } catch {
      toast.error("We couldn't load your listings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (currentUser) load();
  }, [currentUser, load]);

  const save = async (e) => {
    e.preventDefault();
    const found = validateListing(editing.type, editing.form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy("save");
    try {
      await updateListing(editing.type, editing.uid, editing.form);
      toast.success("Listing updated.");
      setEditing(null);
      await load({ silent: true });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy("");
    }
  };

  const remove = async ({ type, record }) => {
    if (!window.confirm(`Remove "${listingName(type, record)}" from Milo?`)) return;
    setBusy(record.uid);
    try {
      await deleteListing(type, record.uid);
      toast.success("Listing removed.");
      await load({ silent: true });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy("");
    }
  };

  return (
    <>
      <StyledProfile>
        <div className="pf-top">
          <Navbar />
          <div className="pf-banner">
            <h1>My listings</h1>
            <p>Your clinics, day cares, NGOs and services on Milo.</p>
          </div>
        </div>
        <div className="pf-content">
          <div className="pf-section-head">
            <h2 style={{ margin: 0 }}>Listings</h2>
            <div className="pf-address-actions">
              <button type="button" className="pf-btn ghost" onClick={() => navigate("/provider-bookings")}>
                Booking requests
              </button>
              <button type="button" className="pf-btn primary" onClick={() => navigate("/list-your-business")}>
                + List a business
              </button>
            </div>
          </div>
          {loading ? (
            <div className="pf-empty">Loading…</div>
          ) : items.length === 0 ? (
            <div className="pf-empty">You haven't listed a business yet.</div>
          ) : (
            items.map((item) =>
              editing?.uid === item.record.uid ? (
                <form key={item.record.uid} className="pf-card" onSubmit={save} noValidate>
                  <h3 className="pf-address-title">Edit {listingName(item.type, item.record)}</h3>
                  <ListingForm type={item.type} form={editing.form} onChange={(form) => setEditing({ ...editing, form })} errors={errors} currentUser={currentUser} idPrefix={`edit-${item.record.uid}`} editing />
                  <div className="pf-actions">
                    <button type="submit" className="pf-btn primary" disabled={busy === "save"}>
                      {busy === "save" ? "Saving…" : "Save changes"}
                    </button>
                    <button type="button" className="pf-btn ghost" onClick={() => setEditing(null)} disabled={busy === "save"}>
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div key={item.record.uid} className="pf-card pf-address">
                  <div>
                    <span className="pf-hint" style={{ textTransform: "uppercase", fontWeight: 800 }}>
                      {LISTING_TYPES[item.type].label}
                    </span>
                    <h3 className="pf-address-title">{listingName(item.type, item.record)}</h3>
                    <p className="pf-address-text">{[item.record.location?.city, item.record.location?.state].filter(Boolean).join(", ")}</p>
                    <span className="pf-hint" style={{ fontWeight: 800, color: listingStatus(item.type, item.record).approved ? "#166534" : "#92400e" }}>
                      {listingStatus(item.type, item.record).text}
                    </span>
                    <div>
                      <ListingReviews serviceType={item.type} serviceUID={item.record.uid} />
                    </div>
                  </div>
                  <div className="pf-address-actions">
                    {item.type === "market" ? (
                      <button type="button" className="pf-btn ghost" onClick={() => navigate(`/my-listings/catalog/${encodeURIComponent(item.record.uid)}`)}>
                        Manage catalog
                      </button>
                    ) : null}
                    <button type="button" className="pf-btn ghost" disabled={Boolean(busy) || Boolean(editing)} onClick={() => { setErrors({}); setEditing({ type: item.type, uid: item.record.uid, form: listingToForm(item.type, item.record) }); }}>
                      Edit
                    </button>
                    <button type="button" className="pf-btn danger" disabled={Boolean(busy)} onClick={() => remove(item)}>
                      {busy === item.record.uid ? "Removing…" : "Remove"}
                    </button>
                  </div>
                </div>
              )
            )
          )}
        </div>
      </StyledProfile>
      <Footer />
    </>
  );
};

export default MyListings;
