// DayCare and Vets are the same page over different data: listing, paging, search and loading come from
// useNearbyDirectory (tested on its own); these tests cover each page's wiring — cards, detail modal, sign-in prompt,
// pagination controls and empty / loading states.
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter } from "react-router-dom";
import { DayCare } from "./DayCare";
import { VetsPage } from "../Vets/Vets";
import { useNearbyDirectory } from "../../utils/hooks/useNearbyDirectory";
import { getCreches } from "../../utils/Functions/creche/getCreches";
import { getVets } from "../../utils/Functions/Vets/getVets";

jest.mock("../../utils/hooks/useNearbyDirectory", () => ({ useNearbyDirectory: jest.fn() }));
jest.mock("../../utils/Functions/creche/getCreches", () => ({ getCreches: jest.fn() }));
jest.mock("../../utils/Functions/Vets/getVets", () => ({ getVets: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("../../components/SEO", () => ({ SEO: () => null }));
jest.mock("../../components/SearchBox", () => ({
  SearchBox: ({ onSearch, placeholder }) => <input aria-label="Search" placeholder={placeholder} onChange={(e) => onSearch(e.target.value)} />,
}));
jest.mock("../../components/LoginModal", () => ({ LoginModal: ({ isOpen, onClose }) => (isOpen ? <div role="dialog" aria-label="Sign in"><button type="button" onClick={onClose}>Close sign in</button></div> : null) }));
const card = (kind) => ({ [kind]: item, onClick, onLoginRequired }) => (
  <div>
    <button type="button" onClick={onClick}>{`Open ${item.name}`}</button>
    <button type="button" onClick={onLoginRequired}>{`Book ${item.name}`}</button>
  </div>
);
const modal = (kind) => ({ [kind]: item, isOpen, onClose, onLoginRequired }) =>
  isOpen ? (
    <div role="dialog" aria-label={`Details of ${item?.name}`}>
      <button type="button" onClick={onClose}>Close details</button>
      <button type="button" onClick={onLoginRequired}>Sign in to book</button>
    </div>
  ) : null;
jest.mock("../../components/DayCareCard", () => card("creche"));
jest.mock("../../components/CrecheDetailModal", () => modal("creche"));
jest.mock("../../components/VetCard", () => card("vet"));
jest.mock("../../components/VetDetailModal", () => modal("vet"));

const directory = (over = {}) => ({
  items: [{ uid: "a", name: "Alpha" }, { name: "Beta" }],
  loading: false,
  page: 0,
  hasMore: true,
  search: jest.fn(),
  nextPage: jest.fn(),
  prevPage: jest.fn(),
  ...over,
});

describe.each([
  // keepsDetails: Vets leaves the detail modal open under the sign-in prompt (back to the vet after signing in).
  ["DayCare", DayCare, getCreches, "No daycares found.", "We couldn't load daycares. Please try again later.", /Search creches/, false],
  ["Vets", VetsPage, getVets, "No vets found.", "We couldn't load vets. Please try again later.", /Search vets/, true],
])("%s page", (_name, Page, fetcher, emptyText, errorMessage, placeholder, keepsDetails) => {
  const show = (state = directory()) => {
    useNearbyDirectory.mockReturnValue(state);
    render(
      <MemoryRouter>
        <Page />
      </MemoryRouter>
    );
    return state;
  };

  it("lists results from its own API with its own error message", () => {
    show();
    expect(useNearbyDirectory).toHaveBeenCalledWith(fetcher, { errorMessage });
    expect(screen.getByRole("button", { name: "Open Alpha" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open Beta" })).toBeInTheDocument();
    expect(screen.getByText("Page 1")).toBeInTheDocument();
    expect(screen.getByPlaceholderText(placeholder)).toBeInTheDocument();
  });

  it("search and paging go to the directory", () => {
    const state = show(directory({ page: 2 }));
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "Pune" } });
    expect(state.search).toHaveBeenCalledWith("Pune");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(state.nextPage).toHaveBeenCalled();
    expect(state.prevPage).toHaveBeenCalled();
    expect(screen.getByText("Page 3")).toBeInTheDocument();
  });

  it("paging buttons are disabled at the ends", () => {
    show(directory({ hasMore: false }));
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("opens and closes the detail modal; booking from it asks guests to sign in", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Open Alpha" }));
    expect(screen.getByRole("dialog", { name: "Details of Alpha" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close details" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Open Beta" }));
    fireEvent.click(screen.getByRole("button", { name: "Sign in to book" }));
    expect(screen.getByRole("dialog", { name: "Sign in" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close sign in" }));
    expect(screen.queryByRole("dialog", { name: "Sign in" })).toBeNull();
    expect(screen.queryByRole("dialog", { name: "Details of Beta" }) !== null).toBe(keepsDetails);
  });

  it("booking from a card asks guests to sign in", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Book Alpha" }));
    expect(screen.getByRole("dialog", { name: "Sign in" })).toBeInTheDocument();
  });

  it("loading and empty states", () => {
    show(directory({ loading: true }));
    expect(screen.queryByRole("button", { name: "Open Alpha" })).toBeNull();
    expect(screen.queryByText(emptyText)).toBeNull();
  });

  it("shows an empty state when nothing matches", () => {
    show(directory({ items: [] }));
    expect(screen.getByText(emptyText)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
  });
});
