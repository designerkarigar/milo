import styled from "styled-components";

export const StyledMatchRequests = styled.div`
  width: 100%;
  font-family: Quicksand;

  .mr-top {
    background: #0066ba;
    padding-bottom: 60px;
  }

  .mr-banner {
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

  .mr-content {
    width: 92%;
    max-width: 980px;
    margin: -30px auto 70px;
    background: white;
    border-radius: 18px;
    box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08);
    padding: 22px;
  }

  .mr-tabs {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 18px;
  }

  .mr-tab {
    border: 1px solid #d6dee8;
    background: #f8fafc;
    color: #334155;
    border-radius: 999px;
    padding: 8px 16px;
    font-weight: 700;
    cursor: pointer;
    font-family: Quicksand;
  }

  .mr-tab.active {
    background: #0066ba;
    border-color: #0066ba;
    color: white;
  }

  .mr-empty,
  .mr-loading {
    text-align: center;
    color: #64748b;
    font-weight: 700;
    padding: 40px 0;
  }

  .mr-card {
    display: flex;
    gap: 16px;
    align-items: center;
    border: 1px solid #ececf4;
    border-radius: 16px;
    padding: 14px;
    margin-bottom: 12px;
  }

  .mr-photo {
    width: 84px;
    height: 84px;
    border-radius: 14px;
    object-fit: cover;
    background: #f1f5f9;
    flex-shrink: 0;
    cursor: pointer;
  }

  .mr-body {
    flex: 1;
    min-width: 0;
  }

  .mr-title {
    margin: 0;
    font-size: 1.15rem;
    color: #0f172a;
  }

  .mr-meta {
    margin: 4px 0 0;
    color: #64748b;
    font-size: 0.92rem;
    font-weight: 600;
  }

  .mr-status {
    display: inline-block;
    margin-top: 8px;
    padding: 3px 10px;
    border-radius: 999px;
    font-size: 0.78rem;
    font-weight: 800;
    letter-spacing: 0.04em;
    background: #e2e8f0;
    color: #334155;
  }

  .mr-status.INITIATED {
    background: #fef3c7;
    color: #92400e;
  }
  .mr-status.ACCEPTED,
  .mr-status.CONFIRMED,
  .mr-status.COMPLETED {
    background: #dcfce7;
    color: #166534;
  }
  .mr-status.REJECTED,
  .mr-status.CANCELED,
  .mr-status.EXPIRED {
    background: #fee2e2;
    color: #991b1b;
  }

  .mr-actions {
    display: flex;
    flex-direction: column;
    gap: 8px;
    flex-shrink: 0;
  }

  .mr-notes {
    margin-top: 8px;
  }

  .mr-note {
    margin: 4px 0;
    font-size: 0.9rem;
    color: #334155;
    overflow-wrap: anywhere;
  }

  .mr-note.mine {
    color: #0f172a;
  }

  .mr-link {
    background: none;
    border: none;
    padding: 0;
    color: #0066ba;
    font: inherit;
    font-size: 0.85rem;
    font-weight: 700;
    cursor: pointer;
  }

  .mr-note-form textarea {
    width: 100%;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    padding: 6px 8px;
    font: inherit;
    resize: vertical;
  }

  .mr-note-form .mr-actions {
    flex-direction: row;
    margin-top: 6px;
  }

  .mr-btn {
    border: none;
    border-radius: 10px;
    padding: 8px 14px;
    font-weight: 700;
    cursor: pointer;
    font-family: Quicksand;
  }

  .mr-btn:disabled {
    opacity: 0.55;
    cursor: wait;
  }

  .mr-btn.primary {
    background: #0066ba;
    color: white;
  }

  .mr-btn.danger {
    background: #fee2e2;
    color: #b91c1c;
  }

  .mr-btn.ghost {
    background: #f1f5f9;
    color: #334155;
  }

  @media (max-width: 600px) {
    .mr-card {
      flex-wrap: wrap;
    }
    .mr-actions {
      flex-direction: row;
      width: 100%;
    }
    .mr-banner h1 {
      font-size: 1.9rem;
    }
  }
`;
