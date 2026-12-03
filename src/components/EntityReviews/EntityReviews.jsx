import React, { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { useAuth } from "../../contexts/AuthContext";
import { StyledEntityReviews } from "./styledComponent";
import {
  addFavourite,
  deleteMyMetadata,
  fetchListingReviews,
  isMyFavourite,
  removeFavourite,
  saveMyReview,
  summarizeRatings,
} from "../../utils/Functions/Metadata/metadataApi";

export const starText = (value) => {
  const full = Math.max(0, Math.min(5, Math.round(Number(value) || 0)));
  return "★".repeat(full) + "☆".repeat(5 - full);
};

export const reviewerName = (review) => {
  const u = review?.user || {};
  return [u.firstName, u.lastName].filter(Boolean).join(" ") || "A Milo member";
};

export const reviewDate = (review) => {
  const t = Number(review?.upddt || review?.crdt || review?.time);
  return Number.isFinite(t) && t > 0 ? new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";
};

/**
 * Reviews (1–5 stars + text) and a favourite toggle for one listing. Signed-out users can read reviews;
 * writing asks them to log in via `onLoginRequired`.
 */
export const EntityReviews = ({ serviceType, serviceUID, onLoginRequired }) => {
  const { currentUser } = useAuth();
  const myUserName = localStorage.getItem("username") || "";
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [favourite, setFavourite] = useState(false);
  const [busy, setBusy] = useState("");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ rating: 0, review: "" });

  const mine = currentUser ? reviews.find((r) => r.userName === myUserName) : null;
  const { average, count } = summarizeRatings(reviews);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, fav] = await Promise.all([
        fetchListingReviews(serviceType, serviceUID),
        currentUser ? isMyFavourite(serviceType, serviceUID).catch(() => false) : false,
      ]);
      setReviews(list);
      setFavourite(fav);
    } catch {
      setReviews([]);
    } finally {
      setLoading(false);
    }
  }, [serviceType, serviceUID, currentUser]);

  useEffect(() => {
    // Review reads sit behind the API authorizer (signed-out GET → 401), so only signed-in users fetch.
    if (serviceType && serviceUID && currentUser) load();
  }, [serviceType, serviceUID, currentUser, load]);

  const requireLogin = () => {
    if (currentUser) return false;
    if (onLoginRequired) onLoginRequired();
    else toast.info("Please log in first.");
    return true;
  };

  const toggleFavourite = async () => {
    if (requireLogin()) return;
    setBusy("fav");
    try {
      if (favourite) await removeFavourite(serviceType, serviceUID);
      else await addFavourite(serviceType, serviceUID);
      setFavourite(!favourite);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy("");
    }
  };

  const startEditing = () => {
    if (requireLogin()) return;
    setDraft({ rating: Number(mine?.rating) || 0, review: mine?.review || "" });
    setEditing(true);
  };

  const save = async () => {
    setBusy("save");
    try {
      await saveMyReview(serviceType, serviceUID, draft, { exists: Boolean(mine) });
      toast.success(mine ? "Review updated." : "Thanks for your review!");
      setEditing(false);
      await load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy("");
    }
  };

  const remove = async () => {
    if (!window.confirm("Delete your review?")) return;
    setBusy("delete");
    try {
      await deleteMyMetadata("reviews", serviceType, serviceUID);
      toast.success("Review deleted.");
      setEditing(false);
      await load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy("");
    }
  };

  if (!currentUser) {
    return (
      <StyledEntityReviews aria-label="Reviews">
        <div className="er-head">
          <h3>Reviews</h3>
        </div>
        <p className="er-muted">Log in to read reviews, write your own and save this to your favourites.</p>
        {onLoginRequired ? (
          <button type="button" className="er-btn primary" onClick={onLoginRequired}>
            Log in
          </button>
        ) : null}
      </StyledEntityReviews>
    );
  }

  return (
    <StyledEntityReviews aria-label="Reviews">
      <div className="er-head">
        <h3>Reviews</h3>
        <button type="button" className={`er-fav ${favourite ? "on" : ""}`} onClick={toggleFavourite} disabled={busy === "fav"} aria-pressed={favourite}>
          {favourite ? "♥ Saved" : "♡ Save to favourites"}
        </button>
      </div>
      <div className="er-avg">
        {count ? (
          <>
            <span className="er-stars" aria-hidden="true">{starText(average)}</span>
            <span>{average.toFixed(1)}</span>
            <span className="er-muted">({count} review{count === 1 ? "" : "s"})</span>
          </>
        ) : (
          <span className="er-muted">{loading ? "Loading reviews…" : "No reviews yet."}</span>
        )}
      </div>

      {editing ? (
        <div className="er-form">
          <div className="er-star-input" role="radiogroup" aria-label="Your rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={draft.rating === n} aria-label={`${n} star${n === 1 ? "" : "s"}`} className={n <= draft.rating ? "on" : ""} onClick={() => setDraft((d) => ({ ...d, rating: n }))}>
                ★
              </button>
            ))}
          </div>
          <textarea aria-label="Your review" maxLength={1000} placeholder="What was your experience?" value={draft.review} onChange={(e) => setDraft((d) => ({ ...d, review: e.target.value }))} />
          <div className="er-actions">
            <button type="button" className="er-btn primary" onClick={save} disabled={busy === "save" || !draft.rating}>
              {busy === "save" ? "Saving…" : mine ? "Update review" : "Post review"}
            </button>
            <button type="button" className="er-btn" onClick={() => setEditing(false)} disabled={busy === "save"}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="er-actions" style={{ marginTop: 10 }}>
          <button type="button" className="er-btn primary" onClick={startEditing}>
            {mine ? "Edit my review" : "Write a review"}
          </button>
          {mine ? (
            <button type="button" className="er-btn danger" onClick={remove} disabled={busy === "delete"}>
              {busy === "delete" ? "Deleting…" : "Delete my review"}
            </button>
          ) : null}
        </div>
      )}

      {reviews.length ? (
        <ul className="er-list">
          {reviews.map((r) => (
            <li key={r.userName} className={`er-item ${mine && r.userName === mine.userName ? "mine" : ""}`}>
              <div className="er-item-head">
                <span>{mine && r.userName === mine.userName ? "You" : reviewerName(r)}</span>
                <span className="er-stars" aria-label={`${Number(r.rating) || 0} out of 5`}>{starText(r.rating)}</span>
              </div>
              {r.review ? <p>{r.review}</p> : null}
              <div className="er-muted">{reviewDate(r)}</div>
            </li>
          ))}
        </ul>
      ) : null}
    </StyledEntityReviews>
  );
};

export default EntityReviews;
