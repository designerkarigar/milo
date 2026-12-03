import styled from "styled-components";

export const TermsStyled = styled.div`
  width: 100%;

  .terms-nav-con {
    width: 100%;
    background-color: rgba(0, 102, 186, 1);
  }

  .terms-body {
    max-width: 900px;
    margin: 0 auto;
    padding: 32px 20px 48px;
    color: #1f2937;
    line-height: 1.65;
  }

  .terms-body h1 {
    font-size: 1.75rem;
    color: #0066ba;
    margin-bottom: 4px;
  }

  .terms-updated {
    color: #6b7280;
    font-size: 0.9rem;
    margin-top: 0;
  }

  .terms-toc {
    background: #f3f7fb;
    border-radius: 8px;
    padding: 12px 16px;
    margin: 20px 0 8px;
  }

  .terms-toc ol {
    margin: 0;
    padding-left: 20px;
    columns: 2 240px;
  }

  .terms-toc li {
    padding: 3px 0;
  }

  .terms-body h2 {
    font-size: 1.2rem;
    color: #0066ba;
    margin: 28px 0 8px;
    scroll-margin-top: 16px;
  }

  .terms-body ul {
    padding-left: 20px;
  }

  .terms-body li {
    margin-bottom: 6px;
  }

  .terms-body a {
    color: #0066ba;
  }

  .terms-contact {
    margin-top: 32px;
    font-weight: 500;
  }
`;
