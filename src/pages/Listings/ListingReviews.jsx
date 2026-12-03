import React, { useEffect, useState } from "react";
import { StyledEntityReviews } from "../../components/EntityReviews/styledComponent";
import { reviewDate, reviewerName, starText } from "../../components/EntityReviews/EntityReviews";
import { fetchListingReviews, summarizeRatings } from "../../utils/Functions/Metadata/metadataApi";

/**
 * Read-only reviews of one of my listings (owners can't review their own listing): a rating summary that expands
 * into the full list. Loads on mount so the summary is visible without a click.
 */
export const ListingReviews = ({ serviceType, serviceUID }) => {
  const [reviews, setReviews] = useState(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetchListingReviews(serviceType, serviceUID)
      .then((rows) => active && setReviews(rows))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [serviceType, serviceUID]);

  if (failed) return <span className="pf-hint">Reviews unavailable right now.</span>;
  if (!reviews) return <span className="pf-hint">Loading reviews…</span>;
  if (!reviews.length) return <span className="pf-hint">No reviews yet.</span>;
  const { average } = summarizeRatings(reviews);

  return (
    <StyledEntityReviews style={{ marginTop: 6 }}>
      <button type="button" className="er-btn" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="er-stars" aria-hidden="true">{starText(average)}</span> {average || "–"} · {reviews.length} review{reviews.length === 1 ? "" : "s"} {open ? "▲" : "▼"}
      </button>
      {open ? (
        <ul className="er-list">
          {reviews.map((r) => (
            <li key={r.userName} className="er-item">
              <div className="er-item-head">
                <span>{reviewerName(r)}</span>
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

export default ListingReviews;
