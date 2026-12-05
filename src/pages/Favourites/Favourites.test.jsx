import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Favourites } from "./Favourites";
import { useAuth } from "../../contexts/AuthContext";
import { fetchListing, fetchMyFavourites, removeFavourite } from "../../utils/Functions/Metadata/metadataApi";
import { toast } from "react-toastify";
import { containerOf } from "../../testSupport/dom";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), success: jest.fn() } }));
jest.mock("../../utils/Functions/Others/resolveS3Url", () => ({ resolveS3Url: (u) => `signed:${u}` }));
jest.mock("../../utils/Functions/Api/apiClient", () => require("../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../../utils/Functions/Metadata/metadataApi", () => ({
  ...jest.requireActual("../../utils/Functions/Metadata/metadataApi"),
  fetchMyFavourites: jest.fn(),
  fetchListing: jest.fn(),
  removeFavourite: jest.fn(),
}));

const favourites = [
  { serviceType: "vets", serviceUID: "v1" },
  { serviceType: "creches", serviceUID: "c1" },
  { serviceType: "ngo", serviceUID: "n1" },
  { serviceType: "legacy", serviceUID: "x1" },
];
const listings = {
  v1: { clinicName: "Rao Clinic", profilePhoto: "rao.jpg", location: { city: "Pune" } },
  c1: { name: "Happy Paws", photos: [{ url: "id.jpg", isIdProof: true }, { url: "hp.jpg" }] },
  n1: null,
  x1: {},
};
const open = () => renderRoute(<Favourites />, { url: "/favourites" });
const cardOf = (name) => containerOf(screen.getByRole("heading", { name }), ".fv-card");

beforeEach(() => {
  useAuth.mockReturnValue({ currentUser: { uid: "u1" } });
  fetchMyFavourites.mockResolvedValue(favourites);
  fetchListing.mockImplementation((type, uid) => Promise.resolve(listings[uid]));
});

it("guests are sent to sign in", () => {
  useAuth.mockReturnValue({ currentUser: null });
  open();
  expect(currentLocation()).toMatch(/^\/home\?signin=1/);
  expect(fetchMyFavourites).not.toHaveBeenCalled();
});

it("shows each saved listing with its type, photo and a link to browse more", async () => {
  open();
  expect(screen.getByText("Loading…")).toBeInTheDocument();
  expect(await screen.findByRole("heading", { name: "Rao Clinic" })).toBeInTheDocument();
  await screen.findByRole("heading", { name: "Unnamed" });
  expect(fetchListing).toHaveBeenCalledWith("creches", "c1");

  const vet = within(cardOf("Rao Clinic"));
  expect(vet.getByText("Vet")).toBeInTheDocument();
  expect(vet.getByText("Pune")).toBeInTheDocument();
  expect(vet.getByRole("img")).toHaveAttribute("src", "signed:rao.jpg");
  expect(vet.getByRole("link", { name: "Browse vets" })).toHaveAttribute("href", "/vets");

  const daycare = within(cardOf("Happy Paws"));
  expect(daycare.getByRole("img")).toHaveAttribute("src", "signed:hp.jpg");
  expect(daycare.getByRole("link", { name: "Browse day cares" })).toHaveAttribute("href", "/daycare");

  const gone = within(cardOf("No longer available"));
  expect(gone.getByText("NGO")).toBeInTheDocument();
  expect(gone.queryByRole("link")).toBeNull();
  expect(gone.queryByRole("img")).toBeNull();
  expect(within(cardOf("Unnamed")).getByText("legacy")).toBeInTheDocument();
});

it("nothing saved yet", async () => {
  fetchMyFavourites.mockResolvedValue([]);
  open();
  expect(await screen.findByText(/Nothing saved yet/)).toBeInTheDocument();
});

it("load failures are reported", async () => {
  fetchMyFavourites.mockRejectedValue(new Error("down"));
  open();
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("We couldn't load your favourites."));
  expect(screen.getByText(/Nothing saved yet/)).toBeInTheDocument();
});

it("removes a favourite; failures keep it", async () => {
  removeFavourite.mockRejectedValueOnce(new Error("Try again")).mockResolvedValueOnce({});
  open();
  await screen.findByRole("heading", { name: "Unnamed" });
  const remove = () => fireEvent.click(within(cardOf("Happy Paws")).getByRole("button", { name: "Remove" }));
  remove();
  expect(within(cardOf("Happy Paws")).getByRole("button", { name: "Removing…" })).toBeDisabled();
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Try again"));
  remove();
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Removed from favourites."));
  expect(removeFavourite).toHaveBeenLastCalledWith("creches", "c1");
  expect(screen.queryByRole("heading", { name: "Happy Paws" })).toBeNull();
  expect(screen.getByRole("heading", { name: "Rao Clinic" })).toBeInTheDocument();
});
