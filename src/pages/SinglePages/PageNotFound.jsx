import React from "react";
import { Link } from "react-router-dom";
import styled from "styled-components";
import not_found_image from "../../images/svgfiles/page-not-found.svg";

const StyledNotFound = styled.main`
  width: 100%;
  min-height: 100vh;
  box-sizing: border-box;
  padding: 24px 16px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 12px;
  text-align: center;
  font-family: Quicksand, sans-serif;

  img {
    width: min(560px, 90vw);
    height: auto;
  }

  h1 {
    margin: 0;
    color: #0066ba;
    font-size: clamp(1.6rem, 4vw, 2.4rem);
  }

  p {
    margin: 0;
    color: #475569;
  }

  .nf-home {
    margin-top: 8px;
    padding: 10px 22px;
    border-radius: 999px;
    background: #f06a8a;
    color: white;
    font-weight: 700;
    text-decoration: none;
  }
`;

/** Shown for any URL that matches no route (the "Page not found" title comes from RouteMeta). */
export const PageNotFound = () => {
  return (
    <StyledNotFound>
      <img src={not_found_image} alt="" aria-hidden="true" />
      <h1>Page not found</h1>
      <p>The page you're looking for doesn't exist or has moved.</p>
      <Link to="/home" className="nf-home">
        Go to the home page
      </Link>
    </StyledNotFound>
  );
};
