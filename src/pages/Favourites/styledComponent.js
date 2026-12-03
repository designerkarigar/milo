import styled from "styled-components";

export const StyledFavourites = styled.div`
  width: 100%;
  font-family: Quicksand;

  .fv-top {
    background: #0066ba;
    padding-bottom: 60px;
  }

  .fv-banner {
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

  .fv-content {
    width: 92%;
    max-width: 980px;
    margin: -30px auto 70px;
    background: white;
    border-radius: 18px;
    box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08);
    padding: 22px;
  }

  .fv-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 14px;
  }

  .fv-card {
    border: 1px solid #ececf4;
    border-radius: 16px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  .fv-photo {
    height: 140px;
    background: #f1f5f9;
    object-fit: cover;
    width: 100%;
  }

  .fv-body {
    padding: 12px;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .fv-type {
    font-size: 0.75rem;
    font-weight: 800;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: #0066ba;
  }

  .fv-name {
    margin: 0;
    font-size: 1.05rem;
    color: #0f172a;
  }

  .fv-meta {
    color: #64748b;
    font-weight: 600;
    font-size: 0.88rem;
  }

  .fv-actions {
    display: flex;
    gap: 8px;
    margin-top: auto;
    padding-top: 10px;
  }

  .fv-btn {
    border: none;
    border-radius: 10px;
    padding: 7px 12px;
    font-weight: 800;
    cursor: pointer;
    font-family: Quicksand;
    background: #f1f5f9;
    color: #334155;
    text-decoration: none;
  }

  .fv-btn.danger {
    background: #fee2e2;
    color: #b91c1c;
  }

  .fv-btn:disabled {
    opacity: 0.6;
    cursor: default;
  }

  .fv-empty {
    text-align: center;
    color: #64748b;
    font-weight: 700;
    padding: 40px 0;
  }
`;
