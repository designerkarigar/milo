import styled from "styled-components";

export const StyledEntityReviews = styled.section`
  font-family: Quicksand, sans-serif;
  margin-top: 8px;

  .er-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }

  .er-head h3 {
    margin: 0;
  }

  .er-avg {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-weight: 800;
    color: #0f172a;
  }

  .er-stars {
    color: #f59e0b;
    letter-spacing: 1px;
  }

  .er-muted {
    color: #64748b;
    font-weight: 600;
    font-size: 0.9rem;
  }

  .er-fav {
    border: 1px solid #f9a8d4;
    background: white;
    color: #be185d;
    border-radius: 999px;
    padding: 6px 14px;
    font-weight: 800;
    cursor: pointer;
    font-family: inherit;
  }

  .er-fav.on {
    background: #fdf2f8;
  }

  .er-fav:disabled,
  .er-btn:disabled {
    opacity: 0.6;
    cursor: default;
  }

  .er-form {
    margin-top: 12px;
    border: 1px solid #ececf4;
    border-radius: 14px;
    padding: 12px;
    display: grid;
    gap: 10px;
  }

  .er-star-input {
    display: flex;
    gap: 4px;
  }

  .er-star-input button {
    border: none;
    background: none;
    font-size: 1.6rem;
    line-height: 1;
    cursor: pointer;
    color: #cbd5e1;
    padding: 0 2px;
  }

  .er-star-input button.on {
    color: #f59e0b;
  }

  .er-form textarea {
    border: 1px solid #d6dee8;
    border-radius: 10px;
    padding: 9px 11px;
    min-height: 70px;
    font-family: inherit;
    font-weight: 600;
    resize: vertical;
  }

  .er-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .er-btn {
    border: none;
    border-radius: 10px;
    padding: 8px 14px;
    font-weight: 800;
    cursor: pointer;
    font-family: inherit;
    background: #f1f5f9;
    color: #334155;
  }

  .er-btn.primary {
    background: #0066ba;
    color: white;
  }

  .er-btn.danger {
    background: #fee2e2;
    color: #b91c1c;
  }

  .er-list {
    list-style: none;
    padding: 0;
    margin: 12px 0 0;
    display: grid;
    gap: 10px;
  }

  .er-item {
    border: 1px solid #ececf4;
    border-radius: 12px;
    padding: 10px 12px;
  }

  .er-item.mine {
    border-color: #bfdbfe;
    background: #f8fbff;
  }

  .er-item-head {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    font-weight: 800;
    color: #0f172a;
  }

  .er-item p {
    margin: 6px 0 0;
    color: #334155;
    font-weight: 600;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
`;
