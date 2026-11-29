import styled from "styled-components";

export const DeleteAccountStyled = styled.div`
  width: 100%;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, #f7f4ff 0%, #ffffff 30%, #ffffff 100%);

  .delete-nav-con {
    width: 100%;
    background-color: #0066ba;
  }

  .delete-content {
    width: min(860px, 92%);
    margin: 0 auto;
    padding: 48px 0 72px;
    color: #1f1a2e;
    line-height: 1.7;
  }

  .delete-eyebrow {
    display: inline-block;
    margin-bottom: 12px;
    padding: 6px 12px;
    border-radius: 999px;
    background: rgba(108, 59, 245, 0.1);
    color: #6c3bf5;
    font-size: 0.85rem;
    font-weight: 600;
  }

  h1 {
    margin: 0 0 14px;
    font-size: clamp(1.8rem, 3vw, 2.35rem);
    line-height: 1.2;
    color: #1a1033;
  }

  h2 {
    margin: 0 0 12px;
    font-size: 1.2rem;
    color: #1a1033;
  }

  p {
    margin: 0 0 12px;
  }

  ul,
  .steps-list {
    margin: 0 0 16px;
    padding-left: 1.25rem;
  }

  li {
    margin-bottom: 8px;
  }

  a {
    color: #6c3bf5;
  }

  .intro-card,
  .info-card,
  .action-card {
    background: #ffffff;
    border: 1px solid rgba(108, 59, 245, 0.12);
    border-radius: 16px;
    box-shadow: 0 8px 24px rgba(26, 16, 51, 0.04);
    padding: 22px 24px;
    margin-bottom: 20px;
  }

  .info-grid {
    display: grid;
    gap: 16px;
    margin-bottom: 4px;
  }

  @media (min-width: 768px) {
    .info-grid {
      grid-template-columns: 1fr 1fr;
    }
  }

  .muted {
    color: #5b5670;
  }

  .primary-btn,
  .secondary-btn {
    appearance: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: none;
    border-radius: 12px;
    padding: 12px 18px;
    font-size: 1rem;
    font-weight: 600;
    cursor: pointer;
    text-decoration: none;
    transition: transform 0.15s ease, box-shadow 0.15s ease, opacity 0.15s ease;
  }

  .primary-btn {
    background: #6c3bf5;
    color: #ffffff;
    box-shadow: 0 8px 18px rgba(108, 59, 245, 0.25);
  }

  .primary-btn:hover {
    transform: translateY(-1px);
  }

  .secondary-btn {
    background: #ffffff;
    color: #3b2a6e;
    border: 1px solid rgba(108, 59, 245, 0.25);
  }

  .button-row {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    margin-top: 16px;
  }

  .contact-block p {
    margin-bottom: 6px;
  }
`;
