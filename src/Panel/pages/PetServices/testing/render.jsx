import React from "react";
import { MemoryRouter, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { render, screen } from "@testing-library/react";

/** Shows where the app navigated to (any route the page under test doesn't own). */
const LocationProbe = () => {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
};

/**
 * Renders a dashboard page the way DashBoardPage does: inside an <Outlet context={session}>, at `url`.
 * Any navigation away lands on a probe; read it with `currentLocation()`.
 */
export const renderPage = (element, { session, url, path }) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route element={<Outlet context={session} />}>
          <Route path={path} element={element} />
          <Route path="*" element={<LocationProbe />} />
        </Route>
      </Routes>
    </MemoryRouter>
  );

export const currentLocation = () => screen.getByTestId("location").textContent;

/** The open dialog (CoreUI modals have role="dialog"); use with within(). */
export const dialog = () => screen.getByRole("dialog");

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A table row by text it contains (rows are named by their content); use with within(). */
export const row = (text) => screen.getByRole("row", { name: new RegExp(escape(text)) });

/** The ok reply body shape every /petServices action returns. */
export const ok = (record, extra = {}) => ({ status: "ok", message: "done", record, ...extra });
