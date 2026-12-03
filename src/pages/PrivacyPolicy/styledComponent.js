import styled from "styled-components";

export const StyledPrivacyPolicy = styled.div`
  width: 100%;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, #f7f4ff 0%, #ffffff 28%, #ffffff 100%);

  .nav-main-con {
    width: 100%;
    background-color: #0066ba;
  }

  .privacy-content {
    width: min(920px, 92%);
    margin: 0 auto;
    padding: 48px 0 72px;
    color: #1f1a2e;
    line-height: 1.7;
  }

  .privacy-eyebrow {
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
    margin: 0 0 12px;
    font-size: clamp(1.8rem, 3vw, 2.4rem);
    line-height: 1.2;
    color: #1a1033;
  }

  h2 {
    margin: 28px 0 12px;
    font-size: 1.25rem;
    color: #1a1033;
  }

  .privacy-meta {
    margin: 0 0 28px;
    color: #5b5670;
    font-size: 0.95rem;
  }

  p {
    margin: 0 0 12px;
  }

  ul {
    margin: 0 0 12px;
    padding-left: 1.25rem;
  }

  li {
    margin-bottom: 8px;
  }

  a {
    color: #6c3bf5;
  }

  .privacy-contact-box {
    margin-top: 8px;
    padding: 20px 22px;
    border-radius: 16px;
    background: rgba(108, 59, 245, 0.06);
    border: 1px solid rgba(108, 59, 245, 0.12);
  }

  .privacy-contact-box p {
    margin-bottom: 6px;
  }

  .privacy-note {
    margin-top: 16px;
    font-size: 0.9rem;
    color: #5b5670;
  }
`;
