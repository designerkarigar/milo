import styled from "styled-components";

export const TermsStyled = styled.div`
  width: 100%;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, #f7f4ff 0%, #ffffff 28%, #ffffff 100%);

  .terms-nav-con {
    width: 100%;
    background-color: #0066ba;
  }

  .terms-content {
    width: min(920px, 92%);
    margin: 0 auto;
    padding: 48px 0 72px;
    color: #1f1a2e;
    line-height: 1.7;
  }

  .terms-eyebrow {
    display: inline-block;
    margin-bottom: 12px;
    padding: 6px 12px;
    border-radius: 999px;
    background: rgba(108, 59, 245, 0.1);
    color: #6c3bf5;
    font-size: 0.85rem;
    font-weight: 600;
    letter-spacing: 0.02em;
  }

  h1 {
    margin: 0 0 12px;
    font-size: clamp(1.8rem, 3vw, 2.4rem);
    line-height: 1.2;
    color: #1a1033;
  }

  .terms-meta {
    margin: 0 0 28px;
    color: #5b5670;
    font-size: 0.95rem;
  }

  .terms-intro {
    margin-bottom: 28px;
    padding: 18px 20px;
    border-left: 4px solid #ffd84d;
    background: rgba(255, 216, 77, 0.18);
    border-radius: 0 12px 12px 0;
  }

  .terms-toc {
    margin: 0 0 36px;
    padding: 22px 24px;
    background: #ffffff;
    border: 1px solid rgba(108, 59, 245, 0.15);
    border-radius: 16px;
    box-shadow: 0 8px 24px rgba(26, 16, 51, 0.04);
  }

  .terms-toc h2 {
    margin: 0 0 14px;
    font-size: 1.15rem;
  }

  .terms-toc ol {
    margin: 0;
    padding-left: 1.2rem;
    columns: 1;
  }

  @media (min-width: 768px) {
    .terms-toc ol {
      columns: 2;
      column-gap: 28px;
    }
  }

  .terms-toc li {
    break-inside: avoid;
    margin-bottom: 8px;
  }

  .terms-toc a {
    color: #6c3bf5;
    text-decoration: none;
  }

  .terms-toc a:hover {
    text-decoration: underline;
  }

  section {
    margin-bottom: 28px;
    scroll-margin-top: 96px;
  }

  section h2 {
    margin: 0 0 12px;
    font-size: 1.25rem;
    color: #1a1033;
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

  .terms-contact-box {
    margin-top: 8px;
    padding: 20px 22px;
    border-radius: 16px;
    background: rgba(108, 59, 245, 0.06);
    border: 1px solid rgba(108, 59, 245, 0.12);
  }

  .terms-contact-box p {
    margin-bottom: 6px;
  }

  .terms-note {
    margin-top: 24px;
    font-size: 0.9rem;
    color: #5b5670;
  }
`;
