import styled from "styled-components";

/** Form grid for the edit-report modal (the modal shell reuses StyledLostFoundReunitedModal). */
export const StyledEditReportFields = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px 14px;
  margin-top: 14px;
  max-height: 58vh;
  overflow-y: auto;
  padding-right: 4px;

  .wide {
    grid-column: 1 / -1;
  }

  label {
    display: flex;
    flex-direction: column;
    gap: 5px;
    font-weight: 700;
    color: #334155;
    font-size: 0.88rem;
  }

  input[type="text"],
  input:not([type]),
  select,
  textarea {
    border: 1px solid #d6dee8;
    border-radius: 10px;
    padding: 9px 11px;
    font-family: Quicksand, sans-serif;
    font-size: 0.94rem;
    font-weight: 600;
    color: #0f172a;
  }

  textarea {
    min-height: 80px;
    resize: vertical;
  }

  .check {
    flex-direction: row;
    align-items: center;
    gap: 8px;
  }

  .error {
    color: #b91c1c;
    font-style: normal;
    font-size: 0.8rem;
  }

  @media (max-width: 560px) {
    grid-template-columns: 1fr;
  }
`;
