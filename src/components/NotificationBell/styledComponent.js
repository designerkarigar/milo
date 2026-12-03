import styled from "styled-components";

export const StyledNotificationBell = styled.a`
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  font-size: 1.6rem;
  /* "&&" doubles the class so this beats the navbar's "a { color: inherit }" (class + element), which otherwise
     turned the bell dark on the blue header. */
  && {
    color: ${(props) => (props.$variant === "light" ? "#0066ba" : "white")};
  }
  text-decoration: none;
  align-self: center;

  &:hover {
    background: rgba(255, 255, 255, 0.15);
  }

  .bell-badge {
    position: absolute;
    top: 2px;
    right: 0;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 999px;
    background: #f06a8a;
    color: white;
    font-family: Quicksand, sans-serif;
    font-size: 0.7rem;
    font-weight: 800;
    line-height: 18px;
    text-align: center;
    box-shadow: 0 0 0 2px ${(props) => (props.$variant === "light" ? "white" : "#0066ba")};
  }
`;
