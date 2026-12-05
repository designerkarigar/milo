// Renders a user-facing page at a URL so route params, query strings and navigation work as in the app.
//
//   renderRoute(<LostFoundDetails />, { url: "/lost-found/r1", path: "/lost-found/:uid" });
//   ...click something that navigates...
//   expect(currentLocation()).toBe("/lost-found");
//
// Any navigation to a route the page doesn't own lands on a probe that shows the new location (and the router
// state, as JSON, for pages that pass state along). Layout chrome (Navbar, Footer, SEO) should be mocked in the test
// file with jest.mock, because those pull in Firebase and the auth context.
import React from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { render, screen } from "@testing-library/react";

const LocationProbe = () => {
  const location = useLocation();
  return (
    <div>
      <div data-testid="location">{`${location.pathname}${location.search}`}</div>
      <div data-testid="location-state">{JSON.stringify(location.state ?? null)}</div>
    </div>
  );
};

// `history`: earlier entries, so navigate(-1) has somewhere to go back to.
// The router is RTL's `wrapper`, so `rerender(element)` re-renders the page in place (same router, same history) —
// e.g. after changing what a mocked useAuth returns.
export const renderRoute = (element, { url = "/", path = url.split("?")[0], history = [] } = {}) => {
  const Router = ({ children }) => (
    <MemoryRouter initialEntries={[...history, url]} initialIndex={history.length}>
      <Routes>
        <Route path={path} element={children} />
        <Route path="*" element={<LocationProbe />} />
      </Routes>
    </MemoryRouter>
  );
  return render(element, { wrapper: Router });
};

/** Where the page navigated to ("/path?query"); throws if it hasn't navigated away. */
export const currentLocation = () => screen.getByTestId("location").textContent;

/** Router state passed with the last navigation (parsed), or null. */
export const currentLocationState = () => JSON.parse(screen.getByTestId("location-state").textContent);
