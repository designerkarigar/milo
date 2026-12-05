import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { StyledMatchRequests } from "../Match-Making/matchRequestsStyled";
import { useRequireLogin } from "../../utils/hooks/useRequireLogin";
import { BOOKING_BUCKETS, PROVIDER_ACTIONS, bucketOf, fetchListingBookings, fetchProviderSummary } from "../../utils/Functions/Bookings/providerBookingsApi";
import { manageBookings } from "../../utils/Functions/Bookings/ManageBookings/manageBookings";

const STATUS_LABEL = { CREATED: "New", CONFIRMED: "Confirmed", APPROVED: "Approved", IN_PROGRESS: "In progress", COMPLETED: "Completed", CANCELED: "Cancelled", REJECTED: "Declined", EXPIRED: "Expired", NO_SHOW: "No-show" };
const STATUS_CLASS = { CREATED: "INITIATED", CONFIRMED: "ACCEPTED", APPROVED: "ACCEPTED", IN_PROGRESS: "IN_PROGRESS", COMPLETED: "COMPLETED", CANCELED: "CANCELED", REJECTED: "REJECTED", EXPIRED: "EXPIRED", NO_SHOW: "REJECTED" };

/** bookingDate is an epoch (newer bookings) or "dd/mm/yyyy" (older ones). */
export const formatBookingDate = (value) => {
  if (value === undefined || value === null || value === "") return "";
  const n = Number(value);
  if (Number.isFinite(n) && n > 0) return new Date(n).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  return String(value);
};

/** /provider-bookings — bookings received by my listings: pick a listing, filter by stage, act. */
export const ProviderBookings = () => {
  const navigate = useNavigate();
  const currentUser = useRequireLogin();
  const [summary, setSummary] = useState({ listings: [], legacy: false, bookings: null });
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [bucket, setBucket] = useState("pending");
  const [listLoading, setListLoading] = useState(false);
  const [busy, setBusy] = useState("");

  // `silent`: refresh after an action — keep the page on screen instead of "Loading…".
  const loadSummary = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const s = await fetchProviderSummary();
      setSummary(s);
      return s;
    } catch (error) {
      toast.error(error.message || "We couldn't load your services.");
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const loadBookings = useCallback(async (listing, legacyBookings, { silent = false } = {}) => {
    if (!silent) setListLoading(true);
    try {
      setBookings(await fetchListingBookings(listing, legacyBookings));
    } catch (error) {
      toast.error(error.message);
      setBookings([]);
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    loadSummary().then((s) => {
      const first = s?.listings?.[0];
      if (first) {
        setSelected(first);
        loadBookings(first, s.legacy ? s.bookings : null);
      }
    });
  }, [currentUser, loadSummary, loadBookings]);

  const choose = (listing) => {
    setSelected(listing);
    setBucket("pending");
    loadBookings(listing, summary.legacy ? summary.bookings : null);
  };

  const act = async (booking, status, label) => {
    setBusy(`${booking.uid}:${status}`);
    try {
      await manageBookings(status, booking.uid);
      toast.success(`Booking ${label.toLowerCase()}.`);
      const s = await loadSummary({ silent: true });
      const fresh = s?.listings?.find((l) => l.serviceUID === selected.serviceUID) || selected;
      setSelected(fresh);
      await loadBookings(fresh, s?.legacy ? s.bookings : null, { silent: true });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy("");
    }
  };

  const visible = useMemo(() => bookings.filter((b) => bucketOf(b.bookingStatus) === bucket), [bookings, bucket]);

  return (
    <>
      <StyledMatchRequests>
        <div className="mr-top">
          <Navbar />
          <div className="mr-banner">
            <h1>Booking requests</h1>
            <p>Bookings customers made with your listings.</p>
          </div>
        </div>
        <div className="mr-content">
          {loading ? (
            <div className="mr-loading">Loading…</div>
          ) : summary.listings.length === 0 ? (
            <div className="mr-empty">
              You don't have any bookable listings yet.{" "}
              <button type="button" className="mr-btn primary" onClick={() => navigate("/list-your-business")}>
                List your business
              </button>
            </div>
          ) : (
            <>
              <div className="mr-tabs" role="tablist" aria-label="Your listings">
                {summary.listings.map((l) => (
                  <button key={l.serviceUID} type="button" role="tab" aria-selected={selected?.serviceUID === l.serviceUID} className={`mr-tab ${selected?.serviceUID === l.serviceUID ? "active" : ""}`} onClick={() => choose(l)}>
                    {l.name}
                    {l.counts?.pending ? ` · ${l.counts.pending} new` : ""}
                  </button>
                ))}
              </div>
              <div className="mr-tabs" role="tablist" aria-label="Booking stage">
                {BOOKING_BUCKETS.map((b) => (
                  <button key={b.key} type="button" role="tab" aria-selected={bucket === b.key} className={`mr-tab ${bucket === b.key ? "active" : ""}`} onClick={() => setBucket(b.key)}>
                    {b.label} ({selected?.counts?.[b.key] ?? 0})
                  </button>
                ))}
              </div>
              {listLoading ? (
                <div className="mr-loading">Loading…</div>
              ) : visible.length === 0 ? (
                <div className="mr-empty">No bookings here.</div>
              ) : (
                visible.map((b) => {
                  const isBusy = busy.startsWith(`${b.uid}:`);
                  return (
                    <div className="mr-card" key={b.uid}>
                      <div className="mr-body">
                        <h3 className="mr-title">{[b.petName, formatBookingDate(b.bookingDate || b.date)].filter(Boolean).join(" · ") || "Booking"}</h3>
                        <p className="mr-meta">{[b.bookingTime, b.serviceCategory, b.noOfDays > 1 ? `${b.noOfDays} days` : ""].filter(Boolean).join(" · ")}</p>
                        {b.petOwnerContact || b.petOwnerEmail ? <p className="mr-meta">Customer: {[b.petOwnerContact, b.petOwnerEmail].filter(Boolean).join(" · ")}</p> : null}
                        {b.notes ? <p className="mr-meta">“{b.notes}”</p> : null}
                        {Number(b.expBillAmount) > 0 ? <p className="mr-meta">₹{b.expBillAmount}</p> : null}
                        <span className={`mr-status ${STATUS_CLASS[b.bookingStatus] || ""}`}>{STATUS_LABEL[b.bookingStatus] || b.bookingStatus}</span>
                      </div>
                      <div className="mr-actions">
                        {(PROVIDER_ACTIONS[b.bookingStatus] || []).map((a) => (
                          <button key={a.status} type="button" className={`mr-btn ${a.tone}`} disabled={isBusy} onClick={() => act(b, a.status, a.label)}>
                            {a.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}
        </div>
      </StyledMatchRequests>
      <Footer />
    </>
  );
};

export default ProviderBookings;
