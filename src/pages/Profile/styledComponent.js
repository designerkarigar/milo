import styled from "styled-components";

export const StyledProfile = styled.div`
  width: 100%;
  font-family: Quicksand;

  .pf-top {
    background: #0066ba;
    padding-bottom: 60px;
  }

  .pf-banner {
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

  .pf-content {
    width: 92%;
    max-width: 860px;
    margin: -30px auto 70px;
    background: white;
    border-radius: 18px;
    box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08);
    padding: 24px;
  }

  .pf-section + .pf-section {
    margin-top: 34px;
    padding-top: 26px;
    border-top: 1px solid #ececf4;
  }

  .pf-section-head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    h2 {
      margin: 0;
    }
  }

  .pf-identity {
    display: flex;
    align-items: center;
    gap: 16px;
    margin-bottom: 18px;
    h2 {
      margin: 0;
      color: #0f172a;
    }
  }

  .pf-photo-btn {
    margin-top: 6px;
    padding: 6px 12px;
    font-size: 0.85rem;
  }

  .pf-avatar {
    width: 64px;
    height: 64px;
    border-radius: 50%;
    object-fit: cover;
  }

  .pf-avatar.placeholder {
    display: flex;
    align-items: center;
    justify-content: center;
    background: #0066ba;
    color: white;
    font-weight: 800;
    font-size: 1.6rem;
  }

  .pf-card {
    border: 1px solid #ececf4;
    border-radius: 16px;
    padding: 18px;
    margin-top: 12px;
  }

  .pf-grid,
  .pf-location {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px 16px;
  }

  .wide {
    grid-column: 1 / -1;
  }

  .pf-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-weight: 700;
    color: #334155;
    font-size: 0.9rem;
  }

  .pf-field input,
  .pf-field textarea {
    border: 1px solid #d6dee8;
    border-radius: 10px;
    padding: 10px 12px;
    font-family: Quicksand;
    font-size: 0.95rem;
    font-weight: 600;
    color: #0f172a;
  }

  .pf-field input[aria-invalid="true"],
  .pf-field textarea[aria-invalid="true"] {
    border-color: #dc2626;
  }

  .pf-error {
    color: #b91c1c;
    font-style: normal;
    font-size: 0.82rem;
    font-weight: 700;
  }

  .pf-hint {
    color: #64748b;
    font-size: 0.86rem;
    font-weight: 600;
    margin: 4px 0 0;
  }

  .pf-subhead {
    margin: 22px 0 0;
    color: #0f172a;
    font-size: 1.05rem;
  }

  .pf-coords {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }

  .pf-actions {
    display: flex;
    gap: 10px;
    margin-top: 18px;
  }

  .pf-btn {
    border: none;
    border-radius: 10px;
    padding: 9px 16px;
    font-weight: 800;
    cursor: pointer;
    font-family: Quicksand;
  }

  .pf-btn:disabled {
    opacity: 0.55;
    cursor: default;
  }

  .pf-btn.primary {
    background: #0066ba;
    color: white;
  }

  .pf-btn.ghost {
    background: #f1f5f9;
    color: #334155;
  }

  .pf-btn.danger {
    background: #fee2e2;
    color: #b91c1c;
  }

  .pf-link {
    border: none;
    background: none;
    color: #0066ba;
    font-weight: 800;
    cursor: pointer;
    padding: 0;
    font-family: Quicksand;
  }

  .pf-presets {
    display: flex;
    gap: 8px;
  }

  .pf-chip {
    border: 1px solid #d6dee8;
    background: #f8fafc;
    color: #334155;
    border-radius: 999px;
    padding: 5px 12px;
    font-weight: 700;
    cursor: pointer;
    font-family: Quicksand;
  }

  .pf-chip.active {
    background: #0066ba;
    border-color: #0066ba;
    color: white;
  }

  .pf-address {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 14px;
  }

  .pf-address-title {
    margin: 0;
    color: #0f172a;
    font-size: 1.02rem;
  }

  .pf-address-text {
    margin: 4px 0 0;
    color: #475569;
    font-weight: 600;
    font-size: 0.92rem;
  }

  /* Wraps on phones — a fixed row (flex-shrink: 0) pushed "+ List a business" past the screen edge. */
  .pf-address-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    min-width: 0;
  }

  .pf-danger h2 {
    margin: 0;
    color: #b91c1c;
  }

  .pf-empty {
    text-align: center;
    color: #64748b;
    font-weight: 700;
    padding: 28px 0;
  }

  @media (max-width: 600px) {
    .pf-grid,
    .pf-location {
      grid-template-columns: 1fr;
    }
    .pf-address {
      flex-direction: column;
      align-items: flex-start;
    }
    .pf-banner h1 {
      font-size: 1.9rem;
    }
  }
`;
