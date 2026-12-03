import styled from "styled-components";

/** Post cards for /community (layered on StyledProfile's pf-* page chrome). */
export const StyledFeed = styled.div`
  .zf-reel {
    padding: 0;
    overflow: hidden;
  }

  .zf-reel-video {
    display: block;
    width: 100%;
    max-height: 70vh;
    background: #000;
  }

  .zf-reel-body {
    padding: 12px 16px;
  }

  .zf-tabs {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .zf-post {
    background: white;
    border: 1px solid #e2e8f0;
    border-radius: 16px;
    padding: 16px;
    margin: 14px 0;
    max-width: 680px;
  }

  .zf-head {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    align-items: baseline;
    color: #475569;
    font-size: 14px;
  }

  .zf-author {
    font-weight: 800;
    color: #0f172a;
  }

  .zf-photos {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(220px, 1fr);
    gap: 8px;
    overflow-x: auto;
    margin: 12px 0;
  }

  .zf-photos img {
    width: 100%;
    max-height: 420px;
    object-fit: cover;
    border-radius: 12px;
    background: #f1f5f9;
  }

  .zf-title {
    font-weight: 800;
    margin: 0 0 4px;
  }

  .zf-text {
    margin: 0;
    color: #334155;
    white-space: pre-wrap;
  }

  .zf-bar {
    display: flex;
    gap: 16px;
    margin-top: 12px;
    align-items: center;
  }

  .zf-action {
    border: none;
    background: none;
    cursor: pointer;
    font-family: Quicksand;
    font-weight: 800;
    color: #475569;
    padding: 4px 0;
  }

  .zf-action.on {
    color: #e11d48;
  }

  .zf-comments {
    border-top: 1px solid #e2e8f0;
    margin-top: 10px;
    padding-top: 10px;
  }

  .zf-comment {
    margin: 0 0 8px;
    font-size: 14px;
  }

  .zf-state {
    font-weight: 800;
    font-size: 13px;
  }

  .zf-state.ok {
    color: #166534;
  }

  .zf-state.warn {
    color: #92400e;
  }

  .zf-state.bad {
    color: #b91c1c;
  }

  .zf-thumbs {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: 10px;
  }

  .zf-thumbs img {
    width: 72px;
    height: 72px;
    object-fit: cover;
    border-radius: 10px;
  }
`;
