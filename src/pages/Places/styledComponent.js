import styled from "styled-components";

const linkButton = `
  .pl-link {
    background: none;
    border: none;
    padding: 0;
    color: #0066ba;
    font: inherit;
    font-weight: 700;
    text-decoration: underline;
    cursor: pointer;
  }
`;

export const StyledPlaces = styled.div`
  width: 100%;
  font-family: Quicksand;
  ${linkButton}

  .pl-top {
    background: #0066ba;
    padding-bottom: 60px;
  }

  .pl-banner {
    text-align: center;
    color: #fecb02;
    padding: 30px 16px 0;
    h1 {
      font-size: 2.6rem;
      margin: 0;
    }
    p {
      color: white;
      margin-top: 8px;
      font-weight: 600;
    }
  }

  .pl-content {
    width: 94%;
    max-width: 1100px;
    margin: -30px auto 70px;
    background: white;
    border-radius: 18px;
    box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08);
    padding: 22px;
  }

  /* Pages pick their desktop columns with the --pl-filter-cols custom property (never an inline
     grid-template-columns: an inline style beats the phone rule below and made filter bars wider than the screen). */
  .pl-filters {
    display: grid;
    grid-template-columns: var(--pl-filter-cols, 2fr 1fr 1fr 1fr auto);
    gap: 10px;
    align-items: end;
  }

  .pl-filters > * {
    min-width: 0;
  }

  .pl-filters label {
    display: flex;
    flex-direction: column;
    gap: 5px;
    font-weight: 700;
    font-size: 0.85rem;
    color: #334155;
  }

  .pl-filters input,
  .pl-filters select {
    width: 100%;
    box-sizing: border-box;
    border: 1px solid #d6dee8;
    border-radius: 10px;
    padding: 9px 11px;
    font-family: Quicksand;
    font-weight: 600;
  }

  .pl-row {
    display: flex;
    gap: 12px;
    align-items: center;
    flex-wrap: wrap;
    margin-top: 12px;
    font-weight: 700;
    color: #334155;
  }

  .pl-btn {
    border: none;
    border-radius: 10px;
    padding: 9px 16px;
    font-weight: 800;
    cursor: pointer;
    font-family: Quicksand;
    background: #f1f5f9;
    color: #334155;
  }

  .pl-btn.primary {
    background: #0066ba;
    color: white;
  }

  .pl-btn:disabled {
    opacity: 0.6;
    cursor: default;
  }

  .pl-grid {
    margin-top: 18px;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
    gap: 14px;
  }

  .pl-card {
    border: 1px solid #ececf4;
    border-radius: 16px;
    overflow: hidden;
    cursor: pointer;
    background: white;
    text-align: left;
    padding: 0;
    font-family: Quicksand;
    display: flex;
    flex-direction: column;
  }

  .pl-card:hover {
    box-shadow: 0 8px 20px rgba(15, 23, 42, 0.08);
  }

  .pl-photo {
    width: 100%;
    height: 150px;
    object-fit: cover;
    background: linear-gradient(135deg, #e0f2fe, #fce7f3);
  }

  .pl-body {
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .pl-type {
    font-size: 0.75rem;
    font-weight: 800;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: #0066ba;
  }

  .pl-name {
    margin: 0;
    font-size: 1.05rem;
    color: #0f172a;
  }

  .pl-meta {
    color: #64748b;
    font-weight: 600;
    font-size: 0.88rem;
  }

  .pl-badge {
    display: inline-block;
    margin-top: 4px;
    padding: 3px 9px;
    border-radius: 999px;
    background: #dcfce7;
    color: #166534;
    font-size: 0.75rem;
    font-weight: 800;
    width: fit-content;
  }

  .pl-badge.pending {
    background: #fef3c7;
    color: #92400e;
  }

  .pl-empty {
    text-align: center;
    color: #64748b;
    font-weight: 700;
    padding: 40px 0;
  }

  .pl-pager {
    display: flex;
    justify-content: center;
    gap: 10px;
    margin-top: 18px;
  }

  @media (max-width: 760px) {
    .pl-filters {
      grid-template-columns: 1fr 1fr;
    }
    .pl-banner h1 {
      font-size: 1.9rem;
    }
  }
`;

export const StyledPlaceModal = styled.div`
  ${linkButton}
  .pm-overlay {
    position: fixed;
    inset: 0;
    z-index: 2000;
    background: rgba(15, 23, 42, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }

  .pm-content {
    position: relative;
    width: min(680px, 100%);
    max-height: calc(100vh - 32px);
    overflow-y: auto;
    background: white;
    border-radius: 20px;
    padding: 22px;
    font-family: Quicksand, sans-serif;
  }

  .pm-close {
    position: absolute;
    top: 12px;
    right: 12px;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    border: none;
    background: #f1f5f9;
    cursor: pointer;
    font-size: 1.2rem;
  }

  .pm-photo {
    width: 100%;
    max-height: 260px;
    object-fit: cover;
    border-radius: 14px;
    margin-top: 10px;
  }

  h2 {
    margin: 0 40px 4px 0;
    color: #0f172a;
  }

  .pm-sub {
    color: #0066ba;
    font-weight: 800;
    font-size: 0.85rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .pm-section {
    margin-top: 14px;
  }

  .pm-section h3 {
    margin: 0 0 6px;
    font-size: 1rem;
  }

  .pm-row {
    color: #334155;
    font-weight: 600;
    margin: 3px 0;
    overflow-wrap: anywhere;
  }

  .pm-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .pm-chip {
    background: #f1f5f9;
    border-radius: 999px;
    padding: 4px 10px;
    font-weight: 700;
    font-size: 0.82rem;
    color: #334155;
  }
`;
