import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Search } from "./Search";
import { useAuth } from "../../contexts/AuthContext";
import { fetchListingForHit, searchAll } from "../../utils/Functions/Search/searchApi";
import { toast } from "react-toastify";
import { currentLocation, currentLocationState, renderRoute } from "../../testSupport/renderRoute";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), info: jest.fn() } }));
jest.mock("../../components/SafeImage/SafeImage", () => ({ SafeImage: ({ src }) => (src ? <img src={src} alt="" /> : null) }));
jest.mock("../../utils/Functions/Others/resolveS3Url", () => ({ resolveS3Url: (u) => `signed:${u}` }));
// Detail modals: a dialog named after the record when open. jest.mock is hoisted above this helper, so the mocked
// components call it lazily at render time.
const mockDialog = (label, prop, isOpen = (props) => Boolean(props[prop])) => (props) =>
  isOpen(props) ? (
    <div role="dialog" aria-label={`${label}: ${props[prop].name}`}>
      <button type="button" onClick={props.onClose}>
        Close
      </button>
    </div>
  ) : null;
jest.mock("../../components/VetDetailModal", () => (props) => mockDialog("Vet", "vet", (p) => p.isOpen)(props));
jest.mock("../../components/CrecheDetailModal", () => (props) => mockDialog("Day care", "creche", (p) => p.isOpen)(props));
jest.mock("../Directory/ProviderDetailModal", () => ({ ProviderDetailModal: (props) => mockDialog("Provider", "provider")(props) }));
jest.mock("../Directory/NgoDirectory", () => ({ NgoModal: (props) => mockDialog("NGO", "ngo")(props) }));
jest.mock("../../utils/Functions/Api/apiClient", () => require("../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../../utils/Functions/Search/searchApi", () => ({ ...jest.requireActual("../../utils/Functions/Search/searchApi"), searchAll: jest.fn(), fetchListingForHit: jest.fn() }));

const hits = [
  { entityType: "vets", uid: "v1", name: "Dr. Rao", city: "Pune", state: "MH", tags: ["dogs", "cats", "birds", "exotic"], profilePhoto: "rao.jpg" },
  { entityType: "services", uid: "s1", name: "Groom Van", photos: [{ url: "id.jpg", isIdProof: true }, { url: "van.jpg" }] },
  { entityType: "ngo", uid: "n1", name: "Paws Trust" },
  { entityType: "creches", uid: "c1", name: "Happy Paws" },
  { entityType: "activists", uid: "a1", name: "" },
  { entityType: "pets", uid: "p 1", name: "Bruno" },
];
const open = (url = "/search?q=dog") => renderRoute(<Search />, { url, path: "/search" });
const card = (name) => screen.getByRole("button", { name: new RegExp(name) });

beforeEach(() => {
  useAuth.mockReturnValue({ currentUser: { uid: "u1" } });
  searchAll.mockResolvedValue(hits);
});

it("guests are sent to sign in", () => {
  useAuth.mockReturnValue({ currentUser: null });
  open();
  expect(currentLocation()).toMatch(/^\/home\?signin=1/);
});

it("prompts for a query and needs at least two characters", () => {
  open("/search");
  expect(screen.getByText("What are you looking for?")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Search", { selector: "input" }), { target: { value: " d " } });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  expect(toast.info).toHaveBeenCalledWith("Type at least 2 characters.");
  expect(searchAll).not.toHaveBeenCalled();
});

it("searches the URL query and groups results by type", async () => {
  open();
  expect(await screen.findByRole("region", { name: "Vets" })).toBeInTheDocument();
  expect(searchAll).toHaveBeenCalledWith("dog", "");
  expect(screen.getByLabelText("Search", { selector: "input" })).toHaveValue("dog");
  const vets = within(screen.getByRole("region", { name: "Vets" }));
  expect(vets.getByText("(1)")).toBeInTheDocument();
  expect(vets.getByText("Pune, MH")).toBeInTheDocument();
  expect(vets.getByText("dogs · cats · birds")).toBeInTheDocument();
  expect(vets.getByRole("img")).toHaveAttribute("src", "signed:rao.jpg");
  expect(within(screen.getByRole("region", { name: "Pet services" })).getByRole("img")).toHaveAttribute("src", "signed:van.jpg");
  expect(card("Unnamed")).toBeDisabled(); // activists have no detail view
});

it("a new search updates the URL; changing the type re-runs it", async () => {
  open();
  await screen.findByRole("region", { name: "Vets" });
  fireEvent.change(screen.getByLabelText("Search", { selector: "input" }), { target: { value: " labrador " } });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  await waitFor(() => expect(searchAll).toHaveBeenLastCalledWith("labrador", ""));
  fireEvent.change(screen.getByLabelText("Type"), { target: { value: "pets" } });
  await waitFor(() => expect(searchAll).toHaveBeenLastCalledWith("labrador", "pets"));
});

it("no results and failures", async () => {
  searchAll.mockResolvedValueOnce([]);
  open("/search?q=zzz");
  expect(await screen.findByText(/No results for/)).toBeInTheDocument();
  searchAll.mockRejectedValueOnce(new Error("down"));
  fireEvent.change(screen.getByLabelText("Type"), { target: { value: "vets" } });
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Search isn't available right now."));
});

it("a one-letter URL query doesn't search", () => {
  open("/search?q=d");
  expect(searchAll).not.toHaveBeenCalled();
  expect(screen.getByText(/No results for/)).toBeInTheDocument();
});

it("pets open their read-only profile", async () => {
  open();
  fireEvent.click(await screen.findByRole("button", { name: /Bruno/ }));
  expect(currentLocation()).toBe("/pet/p%201");
  expect(currentLocationState()).toEqual({ readOnly: true, source: "search" });
});

it("listings open in their own detail modal, normalized for services and NGOs", async () => {
  fetchListingForHit.mockImplementation((hit) =>
    Promise.resolve(
      {
        v1: { uid: "v1", name: "Dr. Rao" },
        c1: { uid: "c1", name: "Happy Paws" },
        s1: { uid: "s1", name: "Groom Van", category: "Grooming Van" },
        n1: { uid: "n1", organizationName: "Paws Trust" },
      }[hit.uid]
    )
  );
  open();
  fireEvent.click(await screen.findByRole("button", { name: /Dr. Rao/ }));
  expect(await screen.findByRole("dialog", { name: "Vet: Dr. Rao" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.queryByRole("dialog")).toBeNull();

  fireEvent.click(card("Happy Paws"));
  expect(await screen.findByRole("dialog", { name: "Day care: Happy Paws" })).toBeInTheDocument();
  fireEvent.click(card("Groom Van"));
  expect(await screen.findByRole("dialog", { name: "Provider: Groom Van" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  fireEvent.click(card("Paws Trust"));
  expect(await screen.findByRole("dialog", { name: "NGO: Paws Trust" })).toBeInTheDocument();
});

it("listings that are gone or fail to load", async () => {
  fetchListingForHit.mockResolvedValueOnce(null).mockResolvedValueOnce({ uid: "n1" }).mockRejectedValueOnce(new Error("down"));
  open();
  fireEvent.click(await screen.findByRole("button", { name: /Dr. Rao/ }));
  await waitFor(() => expect(toast.info).toHaveBeenCalledWith("This listing is no longer available."));
  fireEvent.click(card("Paws Trust")); // record without a name → normalizeNgo drops it
  await waitFor(() => expect(toast.info).toHaveBeenCalledTimes(2));
  fireEvent.click(card("Happy Paws"));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("We couldn't open this listing."));
  expect(card("Happy Paws")).toBeEnabled();
  expect(screen.queryByRole("dialog")).toBeNull();
});
