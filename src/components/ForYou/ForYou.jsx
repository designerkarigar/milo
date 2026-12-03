import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import styled from "styled-components";
import { useAuth } from "../../contexts/AuthContext";
import { fetchHome } from "../../utils/Functions/Home/homeApi";
import { getCurrentCoordinates } from "../../utils/Functions/Others/getCurrentCoordinates";
import { resolveS3Url } from "../../utils/Functions/Others/resolveS3Url";
import { SafeImage } from "../SafeImage/SafeImage";

const StyledForYou = styled.section`
  /* The home page is a centred flex column: without an explicit width this section sizes to its content (every
     card side by side), so the rails never overflow — no scrollbar, and the page's overflow-x: hidden cuts cards off. */
  width: 100%;
  box-sizing: border-box;
  padding: 32px 6vw 8px;
  font-family: Quicksand;

  .fy-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }

  .fy-head h2 {
    margin: 0;
    font-size: 28px;
    color: #0f172a;
  }

  .fy-btn {
    border: 1px solid #0066ba;
    background: white;
    color: #0066ba;
    border-radius: 999px;
    padding: 6px 14px;
    font-weight: 800;
    font-family: Quicksand;
    cursor: pointer;
  }

  .fy-section {
    margin-top: 22px;
  }

  .fy-section-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }

  .fy-section-head h3 {
    margin: 0;
    font-size: 19px;
    color: #0f172a;
  }

  .fy-more {
    color: #0066ba;
    font-weight: 800;
    text-decoration: none;
  }

  .fy-rail {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 180px;
    gap: 12px;
    min-width: 0;
    overflow-x: auto;
    padding: 10px 2px 12px;
    scroll-snap-type: x proximity;
    scrollbar-width: thin;
    scrollbar-color: #94a3b8 transparent;

    &::-webkit-scrollbar {
      height: 8px;
    }
    &::-webkit-scrollbar-thumb {
      background: #94a3b8;
      border-radius: 999px;
    }
  }

  .fy-card {
    scroll-snap-align: start;
    display: block;
    border: 1px solid #e2e8f0;
    border-radius: 14px;
    overflow: hidden;
    background: white;
    color: inherit;
    text-decoration: none;
  }

  .fy-card:hover,
  .fy-card:focus-visible {
    border-color: #0066ba;
  }

  .fy-img {
    width: 100%;
    height: 120px;
    object-fit: cover;
    background: #f1f5f9;
    display: block;
  }

  .fy-body {
    padding: 8px 10px 10px;
  }

  .fy-title {
    font-weight: 800;
    font-size: 14px;
    color: #0f172a;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .fy-sub {
    font-size: 13px;
    color: #64748b;
    min-height: 17px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .fy-note {
    color: #64748b;
    margin: 14px 0;
  }
`;

/** Signed-in home: recommendations from GET /home (or POST /home around the user's current position). */
export const ForYou = () => {
  const { currentUser } = useAuth();
  const [sections, setSections] = useState(null);
  const [error, setError] = useState("");
  const [nearMe, setNearMe] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (coords) => {
    setBusy(true);
    setError("");
    try {
      setSections(await fetchHome(coords));
    } catch (err) {
      setError(err.message || "We couldn't load your recommendations.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (currentUser) load(null);
  }, [currentUser, load]);

  const toggleNearMe = async () => {
    if (nearMe) {
      setNearMe(false);
      load(null);
      return;
    }
    try {
      const coords = await getCurrentCoordinates();
      setNearMe(true);
      load(coords);
    } catch (err) {
      setError(err.message);
    }
  };

  if (!currentUser) return null;
  return (
    <StyledForYou aria-labelledby="for-you-title">
      <div className="fy-head">
        <h2 id="for-you-title">For you</h2>
        <button type="button" className="fy-btn" onClick={toggleNearMe} disabled={busy} aria-pressed={nearMe}>
          {nearMe ? "Use my saved location" : "📍 Near me now"}
        </button>
      </div>
      {error ? (
        <p className="fy-note" role="alert">
          {error}
        </p>
      ) : null}
      {sections === null && !error ? <p className="fy-note">Finding recommendations…</p> : null}
      {sections && sections.length === 0 ? <p className="fy-note">Nothing to recommend yet — add your location and pets in your profile.</p> : null}
      {(sections || []).map((section) => (
        <div className="fy-section" key={section.key}>
          <div className="fy-section-head">
            <h3>{section.title}</h3>
            <Link className="fy-more" to={section.more}>
              See all
            </Link>
          </div>
          <div className="fy-rail">
            {section.cards.map((card) => (
              <Link key={card.key} className="fy-card" to={card.href}>
                <SafeImage className="fy-img" src={resolveS3Url(card.image)} alt="" loading="lazy" />
                <div className="fy-body">
                  <div className="fy-title" title={card.title}>
                    {card.title}
                    {card.verified ? " ✓" : ""}
                  </div>
                  <div className="fy-sub">{card.subtitle}</div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      ))}
    </StyledForYou>
  );
};

export default ForYou;
