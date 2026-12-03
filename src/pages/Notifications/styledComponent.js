import styled from "styled-components";

export const StyledNotifications = styled.div`
  width: 100%;
  font-family: Quicksand;

  .nt-top {
    background: #0066ba;
    padding-bottom: 60px;
  }

  .nt-banner {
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

  .nt-content {
    width: 92%;
    max-width: 860px;
    margin: -30px auto 70px;
    background: white;
    border-radius: 18px;
    box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08);
    padding: 22px;
  }

  .nt-toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 16px;
  }

  .nt-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .nt-tab {
    border: 1px solid #d6dee8;
    background: #f8fafc;
    color: #334155;
    border-radius: 999px;
    padding: 7px 14px;
    font-weight: 700;
    cursor: pointer;
    font-family: Quicksand;
  }

  .nt-tab.active {
    background: #0066ba;
    border-color: #0066ba;
    color: white;
  }

  .nt-actions {
    display: flex;
    gap: 12px;
    align-items: center;
    color: #334155;
    font-weight: 700;
    font-size: 0.92rem;
  }

  .nt-actions label {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    cursor: pointer;
    min-height: 32px;
  }

  /* ≥ 24 px touch targets */
  .nt-actions input[type="checkbox"] {
    width: 24px;
    height: 24px;
    margin: 0;
  }

  .nt-link-btn {
    border: none;
    background: none;
    color: #0066ba;
    font-weight: 800;
    cursor: pointer;
    font-family: Quicksand;
    min-height: 32px;
    padding: 4px 6px;
  }

  .nt-link-btn:disabled {
    color: #94a3b8;
    cursor: default;
  }

  .nt-empty,
  .nt-loading {
    text-align: center;
    color: #64748b;
    font-weight: 700;
    padding: 40px 0;
  }

  .nt-item {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    padding: 14px;
    border-radius: 14px;
    border: 1px solid #ececf4;
    margin-bottom: 10px;
    cursor: pointer;
    background: white;
  }

  .nt-item.unread {
    background: #f0f7ff;
    border-color: #cfe3fb;
  }

  .nt-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    margin-top: 6px;
    flex-shrink: 0;
    background: transparent;
  }

  .nt-item.unread .nt-dot {
    background: #0066ba;
  }

  .nt-body {
    flex: 1;
    min-width: 0;
  }

  .nt-title {
    margin: 0;
    font-size: 1rem;
    color: #0f172a;
  }

  .nt-text {
    margin: 4px 0 0;
    color: #475569;
    font-size: 0.92rem;
    overflow-wrap: anywhere;
  }

  .nt-meta {
    margin-top: 6px;
    color: #94a3b8;
    font-size: 0.8rem;
    font-weight: 700;
    text-transform: capitalize;
  }

  .nt-delete {
    border: none;
    background: none;
    color: #94a3b8;
    font-size: 1.2rem;
    cursor: pointer;
    padding: 0 4px;
    line-height: 1;
  }

  .nt-delete:hover {
    color: #b91c1c;
  }

  .nt-more {
    display: block;
    margin: 16px auto 0;
    border: 1px solid #0066ba;
    background: white;
    color: #0066ba;
    border-radius: 10px;
    padding: 8px 18px;
    font-weight: 800;
    cursor: pointer;
    font-family: Quicksand;
  }

  .nt-more:disabled {
    opacity: 0.6;
    cursor: wait;
  }

  @media (max-width: 600px) {
    .nt-banner h1 {
      font-size: 1.9rem;
    }
  }
`;
