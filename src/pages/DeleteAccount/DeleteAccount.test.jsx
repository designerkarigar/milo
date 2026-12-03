import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { DeleteAccount } from "./DeleteAccount";
import { useAuth } from "../../contexts/AuthContext";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("../../components/SEO", () => ({ SEO: () => null }));

const renderPage = () => render(<MemoryRouter><DeleteAccount /></MemoryRouter>);

describe("DeleteAccount page", () => {
  it("guests (and store / Facebook reviewers) get the email request flow only", () => {
    useAuth.mockReturnValue({ currentUser: null });
    renderPage();
    expect(screen.getByRole("heading", { name: /how to request account deletion/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /request account deletion/i }).getAttribute("href")).toMatch(/^mailto:admin@milo\.social\?subject=/);
    expect(screen.queryByRole("link", { name: /go to my profile/i })).toBeNull();
  });

  it("signed-in users are also pointed to instant in-app deletion on /profile", () => {
    useAuth.mockReturnValue({ currentUser: { uid: "u1" } });
    renderPage();
    expect(screen.getByRole("link", { name: /go to my profile/i }).getAttribute("href")).toBe("/profile");
    expect(screen.getByRole("heading", { name: /how to request account deletion/i })).toBeTruthy();
  });
});
