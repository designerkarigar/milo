import styled from "styled-components";

/** Extra styles for the Registration & Insurance pages; sits inside StyledProfile (pf-* base styles). */
export const StyledCover = styled.div`
  .pc-pets {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 14px;
    margin-top: 14px;
  }

  .pc-pet {
    border: 1px solid #ececf4;
    border-radius: 16px;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .pc-pet h3 {
    margin: 0;
    color: #0f172a;
  }

  .pc-stages {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .pc-badge {
    display: inline-block;
    border-radius: 999px;
    padding: 3px 10px;
    font-size: 0.8rem;
    font-weight: 800;
    background: #f1f5f9;
    color: #334155;
  }
  .pc-badge.ok {
    background: #dcfce7;
    color: #166534;
  }
  .pc-badge.info {
    background: #dbeafe;
    color: #1e40af;
  }
  .pc-badge.warn {
    background: #fef3c7;
    color: #92400e;
  }
  .pc-badge.bad {
    background: #fee2e2;
    color: #b91c1c;
  }

  .pc-next {
    background: #eff6ff;
    border: 1px solid #bfdbfe;
    border-radius: 14px;
    padding: 14px 16px;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    font-weight: 700;
    color: #1e3a8a;
  }

  .pc-steps {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    margin-top: 14px;
  }

  .pc-step {
    border: 1px solid #ececf4;
    border-radius: 14px;
    padding: 14px;
  }

  .pc-step h3 {
    margin: 0 0 8px;
    font-size: 1rem;
    color: #0f172a;
  }

  .pc-row {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 0;
    font-weight: 600;
    color: #334155;
  }

  .pc-row + .pc-row {
    border-top: 1px dashed #e2e8f0;
  }

  .pc-muted {
    color: #64748b;
    font-weight: 600;
  }

  .pc-alert {
    border-radius: 12px;
    padding: 10px 12px;
    font-weight: 700;
    margin-top: 10px;
    background: #fef3c7;
    color: #92400e;
  }
  .pc-alert.bad {
    background: #fee2e2;
    color: #b91c1c;
  }
  .pc-alert.ok {
    background: #dcfce7;
    color: #166534;
  }

  .pf-field select {
    border: 1px solid #d6dee8;
    border-radius: 10px;
    padding: 10px 12px;
    font-family: Quicksand;
    font-size: 0.95rem;
    font-weight: 600;
    color: #0f172a;
    background: white;
  }

  .pc-doc {
    border: 1px solid #ececf4;
    border-radius: 12px;
    padding: 12px;
    margin-top: 10px;
  }

  .pc-doc-head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 8px;
    align-items: baseline;
  }

  .pc-doc-head strong {
    color: #0f172a;
  }

  .pc-file {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    margin-top: 8px;
    font-weight: 600;
    color: #334155;
    overflow-wrap: anywhere;
  }

  .pc-upload {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 10px;
    margin-top: 10px;
  }

  .pc-slots-day {
    margin-top: 10px;
  }

  .pc-slots-day strong {
    display: block;
    color: #0f172a;
    margin-bottom: 6px;
  }

  .pc-slots {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .pc-choice {
    border: 1px solid #ececf4;
    border-radius: 12px;
    padding: 12px;
    margin-top: 8px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    cursor: pointer;
    background: white;
    width: 100%;
    text-align: left;
    font-family: Quicksand;
  }

  .pc-choice.active {
    border-color: #0066ba;
    box-shadow: 0 0 0 2px rgba(0, 102, 186, 0.15);
  }

  .pc-timeline {
    list-style: none;
    margin: 10px 0 0;
    padding: 0;
  }

  .pc-timeline li {
    position: relative;
    padding: 0 0 12px 18px;
    border-left: 2px solid #e2e8f0;
    margin-left: 6px;
    color: #334155;
    font-weight: 600;
  }

  .pc-timeline li::before {
    content: "";
    position: absolute;
    left: -6px;
    top: 4px;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #0066ba;
  }

  .pc-consent {
    background: #f8fafc;
    border-radius: 12px;
    padding: 12px 16px;
    margin-top: 12px;
  }

  .pc-consent ul {
    margin: 6px 0 10px;
    padding-left: 18px;
    color: #334155;
    font-weight: 600;
  }

  .pc-consent label {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    font-weight: 700;
    color: #0f172a;
  }

  .pc-quote {
    border: 1px solid #ececf4;
    border-radius: 12px;
    padding: 12px;
    margin-top: 10px;
  }

  .pc-quote h4 {
    margin: 0;
    color: #0f172a;
  }

  @media (max-width: 600px) {
    .pc-steps {
      grid-template-columns: 1fr;
    }
  }
`;
