import React, { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { ListBusiness } from "./ListBusiness";
import { ListingForm } from "./ListingForm";
import { ListingReviews } from "./ListingReviews";
import { MyListings } from "./MyListings";
import { CatalogManager } from "./CatalogManager";
import { useAuth } from "../../contexts/AuthContext";
import { createListing, deleteListing, fetchMyListings, googlePlaceDetails, listingToForm, searchGooglePlaces, updateListing } from "../../utils/Functions/Listings/listingsApi";
import { fetchListingReviews } from "../../utils/Functions/Metadata/metadataApi";
import { createItem, deleteItem, listCatalog, updateItem } from "../../utils/Functions/Market/marketApi";
import { uploadPetImageToFirebase } from "../../utils/Functions/Pets/uploadPetImageToFirebase";
import { toast } from "react-toastify";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";
import { containerOf, fileInputs } from "../../testSupport/dom";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn() } }));
jest.mock("../Profile/LocationFields", () => ({
  LocationFields: ({ value, onChange, errors }) => (
    <>
      <input aria-label="City" value={value.city} onChange={(e) => onChange({ ...value, city: e.target.value })} />
      {errors.city ? <em>{errors.city}</em> : null}
    </>
  ),
}));
jest.mock("../../utils/Functions/Others/resolveS3Url", () => ({ resolveS3Url: (u) => `signed:${u}` }));
jest.mock("../../utils/Functions/Pets/uploadPetImageToFirebase", () => ({ uploadPetImageToFirebase: jest.fn() }));
jest.mock("../../utils/Functions/Api/apiClient", () => require("../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../../utils/Functions/Listings/listingsApi", () => ({
  ...jest.requireActual("../../utils/Functions/Listings/listingsApi"),
  createListing: jest.fn(),
  updateListing: jest.fn(),
  deleteListing: jest.fn(),
  fetchMyListings: jest.fn(),
  searchGooglePlaces: jest.fn(),
  googlePlaceDetails: jest.fn(),
}));
jest.mock("../../utils/Functions/Metadata/metadataApi", () => ({ ...jest.requireActual("../../utils/Functions/Metadata/metadataApi"), fetchListingReviews: jest.fn() }));
jest.mock("../../utils/Functions/Market/marketApi", () => ({
  ...jest.requireActual("../../utils/Functions/Market/marketApi"),
  listCatalog: jest.fn(),
  createItem: jest.fn(),
  updateItem: jest.fn(),
  deleteItem: jest.fn(),
}));

const me = { uid: "u1" };
// Field labels carry " *", hints and errors, so match them by their start.
const field = (label) => screen.getByLabelText(new RegExp(`^${label}`));
const change = (label, value) => fireEvent.change(field(label), { target: { value } });
const image = (name) => new File(["x"], name, { type: "image/png" });

beforeEach(() => {
  useAuth.mockReturnValue({ currentUser: me });
  window.confirm = jest.fn(() => true);
  fetchListingReviews.mockResolvedValue([]);
});

describe("listing form", () => {
  let latest;
  const Harness = ({ type, editing }) => {
    const [form, setForm] = useState(() => listingToForm(type));
    latest = form;
    return <ListingForm type={type} form={form} onChange={setForm} currentUser={me} editing={editing} />;
  };

  it("renders every field type and keeps the form in sync", () => {
    render(<Harness type="creches" />);
    change("Capacity", "12");
    change("Separate area for dogs", "Yes");
    change("About", "Big garden");
    fireEvent.click(screen.getByRole("button", { name: "Mon" }));
    fireEvent.click(screen.getByRole("button", { name: "Wed" }));
    expect(screen.getByRole("button", { name: "Mon" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Mon" }));
    fireEvent.click(screen.getByRole("button", { name: "+ Add hours" }));
    fireEvent.click(screen.getByRole("button", { name: "+ Add hours" }));
    fireEvent.change(screen.getByLabelText("Slot 1 from"), { target: { value: "07:30" } });
    fireEvent.change(screen.getByLabelText("Slot 2 to"), { target: { value: "20:00" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]);
    expect(latest).toEqual(
      expect.objectContaining({ capacity: "12", separateAreaForDogs: "Yes", aboutUs: "Big garden", daysOfOperation: ["Wednesday"], availableHours: [{ from: "09:00", to: "20:00" }] })
    );
  });

  it("select, checkbox and multi-choice fields", () => {
    render(<Harness type="services" />);
    expect(Array.from(field("Service").options).map((o) => o.textContent)).toEqual(["Choose…", "Dog Walker", "Dog Trainer", "Grooming Van"]);
    change("Service", "Dog Trainer");
    fireEvent.click(field("Comes to the customer's home"));
    expect(latest).toEqual(expect.objectContaining({ serviceType: "Dog Trainer", providesHomeService: true }));
    cleanup();

    render(<Harness type="market" />);
    fireEvent.click(screen.getByRole("button", { name: "Online" }));
    fireEvent.click(screen.getByRole("button", { name: "In store" }));
    fireEvent.click(screen.getByRole("button", { name: "Online" }));
    expect(latest.storeType).toEqual(["OFFLINE"]);
  });

  it("edit-only fields appear only when editing", () => {
    render(<Harness type="places" />);
    expect(screen.queryByLabelText(/^Visibility/)).toBeNull();
    cleanup();
    render(<Harness type="places" editing />);
    expect(field("Visibility")).toBeInTheDocument();
  });

  it("uploads up to six images; the first is the cover", async () => {
    uploadPetImageToFirebase.mockImplementation(({ file }) => Promise.resolve(`up/${file.name}`));
    render(<Harness type="vets" />);
    const files = [new File(["x"], "notes.txt", { type: "text/plain" }), ...["a", "b", "c", "d", "e", "f", "g"].map((n) => image(`${n}.png`))];
    fireEvent.change(fileInputs()[0], { target: { files } });
    expect(screen.getByText("Uploading…")).toBeInTheDocument();
    expect(await screen.findByAltText("Cover")).toHaveAttribute("src", "signed:up/a.png");
    expect(screen.getByAltText("Photo 6")).toBeInTheDocument();
    expect(uploadPetImageToFirebase).toHaveBeenCalledTimes(6);
    expect(uploadPetImageToFirebase).toHaveBeenCalledWith({ file: files[1], currentUser: me });
    expect(screen.queryByText("+ Add photos")).toBeNull();

    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]);
    expect(screen.getByAltText("Cover")).toHaveAttribute("src", "signed:up/b.png");
    expect(screen.getByText("+ Add photos")).toBeInTheDocument();
  });

  it("non-images are ignored and upload failures are reported", async () => {
    render(<Harness type="vets" />);
    fireEvent.change(fileInputs()[0], { target: { files: [new File(["x"], "a.pdf", { type: "application/pdf" })] } });
    expect(uploadPetImageToFirebase).not.toHaveBeenCalled();

    uploadPetImageToFirebase.mockRejectedValueOnce(new Error("Storage full")).mockRejectedValueOnce(new Error(""));
    fireEvent.change(fileInputs()[0], { target: { files: [image("a.png")] } });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Storage full"));
    expect(await screen.findByText("+ Add photos")).toBeInTheDocument();
    fireEvent.change(fileInputs()[0], { target: { files: [image("b.png")] } });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Photo upload failed."));
    expect(latest.photos).toEqual([]);
  });
});

describe("list your business", () => {
  const open = () => renderRoute(<ListBusiness />, { url: "/list-your-business" });
  const pick = (label) => fireEvent.click(screen.getByRole("radio", { name: label }));
  const submit = () => fireEvent.click(screen.getByRole("button", { name: "Submit listing" }));

  it("guests are sent to sign in", () => {
    useAuth.mockReturnValue({ currentUser: null });
    open();
    expect(currentLocation()).toMatch(/^\/home\?signin=1/);
  });

  it("validates, then submits a new listing for review", async () => {
    createListing.mockResolvedValue({});
    open();
    expect(screen.queryByRole("button", { name: "Submit listing" })).toBeNull();
    pick("Groomer, walker or trainer");
    expect(screen.getByRole("radio", { name: "Groomer, walker or trainer" })).toHaveAttribute("aria-checked", "true");
    expect(screen.queryByText("Already on Google Maps?")).toBeNull();
    submit();
    expect(toast.error).toHaveBeenCalledWith("Please fix the highlighted fields.");
    expect(screen.getAllByText("Required.")).toHaveLength(3);
    expect(screen.getByText("City is required.")).toBeInTheDocument();
    expect(createListing).not.toHaveBeenCalled();

    change("Service", "Dog Walker");
    change("Your name / business name", "Walkies");
    change("Phone", "123");
    fireEvent.change(screen.getByLabelText("City"), { target: { value: "Pune" } });
    submit();
    expect(screen.getByText("Enter a valid phone number.")).toBeInTheDocument();
    change("Phone", "98765 43210");
    submit();
    expect(screen.getByRole("button", { name: "Submitting…" })).toBeDisabled();
    await waitFor(() => expect(currentLocation()).toBe("/my-listings"));
    expect(createListing).toHaveBeenCalledWith("services", expect.objectContaining({ serviceType: "Dog Walker", fullName: "Walkies", mobile: "98765 43210", location: expect.objectContaining({ city: "Pune" }) }));
    expect(toast.success).toHaveBeenCalledWith("Listing submitted! It will appear once the Milo team verifies it.");
  });

  it("a rejected submission keeps the form", async () => {
    createListing.mockRejectedValue(new Error("Duplicate listing"));
    open();
    pick("Pet shop");
    change("Shop name", "Paws Mart");
    change("Phone", "9876543210");
    fireEvent.change(screen.getByLabelText("City"), { target: { value: "Pune" } });
    submit();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Duplicate listing"));
    expect(screen.getByRole("button", { name: "Submit listing" })).toBeEnabled();
    expect(field("Shop name")).toHaveValue("Paws Mart");
  });

  it("prefills from a Google Maps place and keeps its id", async () => {
    searchGooglePlaces.mockResolvedValue({
      places: [{ googlePlaceId: "g1", name: "Rao Clinic", address: "MG Road" }, { googlePlaceId: "g2", name: "Old Clinic", address: "FC Road", alreadyListed: ["v9"] }],
      attribution: "Powered by Google",
    });
    googlePlaceDetails.mockResolvedValue({ draft: { name: "Dr Rao", mobile: "9876543210", services: ["Surgery"], googlePlaceId: "g1" } });
    createListing.mockResolvedValue({});
    open();
    pick("Vet clinic");
    const query = screen.getByLabelText("Business name on Google Maps");
    fireEvent.change(query, { target: { value: "r" } });
    fireEvent.click(screen.getByRole("button", { name: "Find" }));
    expect(searchGooglePlaces).not.toHaveBeenCalled();

    fireEvent.change(query, { target: { value: "rao" } });
    fireEvent.click(screen.getByRole("button", { name: "Find" }));
    expect(await screen.findByText("Rao Clinic")).toBeInTheDocument();
    expect(searchGooglePlaces).toHaveBeenCalledWith("rao", "vets");
    expect(screen.getByText("Powered by Google")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Already on Milo" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Use this" }));
    expect(await screen.findByText("Filled in from “Rao Clinic”.")).toBeInTheDocument();
    expect(googlePlaceDetails).toHaveBeenCalledWith("g1", "vets");
    expect(toast.success).toHaveBeenCalledWith("Details filled in from Google Maps — please check them.");
    expect(screen.queryByText("Old Clinic")).toBeNull();
    expect(field("Vet's name")).toHaveValue("Dr Rao");
    expect(field("Services")).toHaveValue("Surgery");

    fireEvent.change(screen.getByLabelText("City"), { target: { value: "Pune" } });
    submit();
    await waitFor(() => expect(createListing).toHaveBeenCalledWith("vets", expect.objectContaining({ name: "Dr Rao", googlePlaceId: "g1" })));
  });

  it("the Google draft's name fills the type's own name field", async () => {
    searchGooglePlaces.mockResolvedValue({ places: [{ googlePlaceId: "g1", name: "Happy Paws", address: "" }], attribution: "" });
    googlePlaceDetails.mockResolvedValue({ draft: { name: "Happy Paws", googlePlaceId: "g1" } });
    open();
    pick("Pet day care / boarding");
    fireEvent.change(screen.getByLabelText("Business name on Google Maps"), { target: { value: "happy" } });
    fireEvent.click(screen.getByRole("button", { name: "Find" }));
    fireEvent.click(await screen.findByRole("button", { name: "Use this" }));
    await waitFor(() => expect(field("Day care name")).toHaveValue("Happy Paws"));
  });

  it("Google: no matches, errors and places already on Milo", async () => {
    searchGooglePlaces.mockResolvedValueOnce({ places: [], attribution: "" }).mockRejectedValueOnce(new Error("Quota exceeded"));
    open();
    pick("Animal welfare NGO");
    const query = screen.getByLabelText("Business name on Google Maps");
    fireEvent.change(query, { target: { value: "paws" } });
    fireEvent.click(screen.getByRole("button", { name: "Find" }));
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith("No matching place on Google Maps — fill in the details below."));
    fireEvent.click(screen.getByRole("button", { name: "Find" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Quota exceeded"));
    expect(screen.getByRole("button", { name: "Find" })).toBeEnabled();

    searchGooglePlaces.mockResolvedValue({ places: [{ googlePlaceId: "g1", name: "Paws Trust", address: "" }], attribution: "" });
    googlePlaceDetails.mockResolvedValueOnce({ canCreate: false }).mockRejectedValueOnce(new Error("Place not found"));
    fireEvent.click(screen.getByRole("button", { name: "Find" }));
    fireEvent.click(await screen.findByRole("button", { name: "Use this" }));
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith("This place is already listed on Milo."));
    fireEvent.click(screen.getByRole("button", { name: "Use this" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Place not found"));
    expect(field("Organisation name")).toHaveValue("");
  });

  it("switching type starts a fresh form", () => {
    open();
    pick("Vet clinic");
    change("Vet's name", "Dr Rao");
    fireEvent.change(screen.getByLabelText("Business name on Google Maps"), { target: { value: "rao" } });
    pick("Pet shop");
    pick("Vet clinic");
    expect(field("Vet's name")).toHaveValue("");
    expect(screen.getByLabelText("Business name on Google Maps")).toHaveValue("");
  });
});

describe("my listings", () => {
  const listings = [
    { type: "vets", record: { uid: "v1", name: "Dr Rao", mobile: "9876543210", location: { city: "Pune", state: "MH" }, verified: true } },
    { type: "market", record: { uid: "m 1", name: "Paws Mart", location: { city: "Pune" } } },
    { type: "places", record: { uid: "pl1", name: "Bark Cafe", status: "DRAFT" } },
  ];
  const open = () => renderRoute(<MyListings />, { url: "/my-listings" });
  const cardOf = (name) => containerOf(screen.getByRole("heading", { name }), ".pf-card");
  // Each card loads its reviews on mount; let remounted cards settle before the test ends.
  const reviewsSettled = () => waitFor(() => expect(screen.queryByText("Loading reviews…")).toBeNull());

  beforeEach(() => fetchMyListings.mockResolvedValue(listings));

  it("guests are sent to sign in", () => {
    useAuth.mockReturnValue({ currentUser: null });
    open();
    expect(currentLocation()).toMatch(/^\/home\?signin=1/);
    expect(fetchMyListings).not.toHaveBeenCalled();
  });

  it("lists each listing with its type, place and approval state", async () => {
    open();
    expect(screen.getByText("Loading…")).toBeInTheDocument();
    const vet = within(containerOf(await screen.findByRole("heading", { name: "Dr Rao" }), ".pf-card"));
    expect(vet.getByText("Vet clinic")).toBeInTheDocument();
    expect(vet.getByText("Pune, MH")).toBeInTheDocument();
    expect(vet.getByText("✓ Verified")).toBeInTheDocument();
    expect(within(cardOf("Paws Mart")).getByText("Awaiting verification")).toBeInTheDocument();
    expect(within(cardOf("Bark Cafe")).getByText("Draft (hidden)")).toBeInTheDocument();
    expect(await screen.findAllByText("No reviews yet.")).toHaveLength(3);
    expect(fetchListingReviews).toHaveBeenCalledWith("market", "m 1");
    expect(within(cardOf("Dr Rao")).queryByRole("button", { name: "Manage catalog" })).toBeNull();
  });

  it("shops link to their catalog; header actions navigate", async () => {
    open();
    fireEvent.click(within(containerOf(await screen.findByRole("heading", { name: "Paws Mart" }), ".pf-card")).getByRole("button", { name: "Manage catalog" }));
    expect(currentLocation()).toBe("/my-listings/catalog/m%201");
    cleanup();
    open();
    fireEvent.click(screen.getByRole("button", { name: "Booking requests" }));
    expect(currentLocation()).toBe("/provider-bookings");
    cleanup();
    open();
    fireEvent.click(screen.getByRole("button", { name: "+ List a business" }));
    expect(currentLocation()).toBe("/list-your-business");
    await waitFor(() => expect(fetchMyListings).toHaveBeenCalledTimes(3));
  });

  it("empty and failed loads", async () => {
    fetchMyListings.mockResolvedValueOnce([]);
    open();
    expect(await screen.findByText("You haven't listed a business yet.")).toBeInTheDocument();
    cleanup();
    fetchMyListings.mockRejectedValueOnce(new Error("down"));
    open();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("We couldn't load your listings."));
  });

  it("edits a listing in place, validating first", async () => {
    updateListing.mockResolvedValue({});
    open();
    fireEvent.click(within(containerOf(await screen.findByRole("heading", { name: "Dr Rao" }), ".pf-card")).getByRole("button", { name: "Edit" }));
    expect(screen.getByRole("heading", { name: "Edit Dr Rao" })).toBeInTheDocument();
    within(cardOf("Paws Mart"))
      .getAllByRole("button")
      .filter((b) => b.textContent === "Edit")
      .forEach((b) => expect(b).toBeDisabled());
    expect(field("Vet's name")).toHaveValue("Dr Rao");
    change("Vet's name", " ");
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(screen.getByText("Required.")).toBeInTheDocument();
    expect(updateListing).not.toHaveBeenCalled();

    change("Vet's name", "Dr Asha Rao");
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Listing updated."));
    expect(updateListing).toHaveBeenCalledWith("vets", "v1", expect.objectContaining({ name: "Dr Asha Rao", location: expect.objectContaining({ city: "Pune" }) }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull());
    expect(fetchMyListings).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("Loading…")).toBeNull(); // silent refresh keeps the list on screen
    await reviewsSettled();
  });

  it("a failed save keeps the editor; Cancel closes it", async () => {
    updateListing.mockRejectedValue(new Error("Not your listing"));
    open();
    fireEvent.click(within(containerOf(await screen.findByRole("heading", { name: "Bark Cafe" }), ".pf-card")).getByRole("button", { name: "Edit" }));
    expect(field("Visibility")).toHaveValue("DRAFT");
    change("Type of place", field("Type of place").options[1].value);
    change("City", "Pune");
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Not your listing"));
    expect(screen.getByRole("heading", { name: "Edit Bark Cafe" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("heading", { name: "Bark Cafe" })).toBeInTheDocument();
    await reviewsSettled();
  });

  it("removing asks first and reports failures", async () => {
    deleteListing.mockRejectedValueOnce(new Error("In use")).mockResolvedValueOnce({});
    open();
    const remove = () => fireEvent.click(within(cardOf("Paws Mart")).getByRole("button", { name: "Remove" }));
    await screen.findByRole("heading", { name: "Paws Mart" });
    window.confirm.mockReturnValueOnce(false);
    remove();
    expect(window.confirm).toHaveBeenCalledWith('Remove "Paws Mart" from Milo?');
    expect(deleteListing).not.toHaveBeenCalled();
    remove();
    expect(within(cardOf("Paws Mart")).getByRole("button", { name: "Removing…" })).toBeDisabled();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("In use"));
    remove();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Listing removed."));
    expect(deleteListing).toHaveBeenLastCalledWith("market", "m 1");
    await waitFor(() => expect(fetchMyListings).toHaveBeenCalledTimes(2));
    await reviewsSettled();
  });
});

describe("listing reviews (owner view)", () => {
  const reviews = [
    { userName: "a", rating: 5, review: "Lovely", user: { firstName: "Asha", lastName: "R" }, crdt: Date.UTC(2026, 10, 2) },
    { userName: "b", rating: 3 },
  ];

  it("summarises and expands into the list", async () => {
    fetchListingReviews.mockResolvedValue(reviews);
    render(<ListingReviews serviceType="vets" serviceUID="v1" />);
    expect(screen.getByText("Loading reviews…")).toBeInTheDocument();
    const toggle = await screen.findByRole("button", { name: /4 · 2 reviews ▼/ });
    expect(fetchListingReviews).toHaveBeenCalledWith("vets", "v1");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Asha R")).toBeInTheDocument();
    expect(screen.getByText("A Milo member")).toBeInTheDocument();
    expect(screen.getByLabelText("5 out of 5")).toBeInTheDocument();
    expect(screen.getByLabelText("3 out of 5")).toBeInTheDocument();
    expect(screen.getByText("Lovely")).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(screen.queryByText("Asha R")).toBeNull();
  });

  it("one review, none, and failures", async () => {
    fetchListingReviews.mockResolvedValueOnce([reviews[1]]);
    render(<ListingReviews serviceType="vets" serviceUID="v1" />);
    expect(await screen.findByRole("button", { name: /1 review ▼/ })).toBeInTheDocument();
    cleanup();
    fetchListingReviews.mockRejectedValueOnce(new Error("down"));
    render(<ListingReviews serviceType="vets" serviceUID="v1" />);
    expect(await screen.findByText("Reviews unavailable right now.")).toBeInTheDocument();
  });

  it("a response after unmount is ignored", async () => {
    let resolve;
    fetchListingReviews.mockReturnValue(new Promise((r) => (resolve = r)));
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    const { unmount } = render(<ListingReviews serviceType="vets" serviceUID="v1" />);
    unmount();
    resolve(reviews);
    await Promise.resolve();
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });
});

describe("shop catalog", () => {
  const items = [
    { uid: "i1", name: "Kibble", brand: "Acme", category: "FOOD", price: 1499, currency: "INR", status: "ACTIVE", photos: [{ url: "k.jpg" }] },
    { uid: "i2", name: "Rope toy", status: "LEGACY", inStock: false },
  ];
  const open = () => renderRoute(<CatalogManager />, { url: "/my-listings/catalog/m1", path: "/my-listings/catalog/:marketId" });
  const cardOf = (name) => containerOf(screen.getByRole("heading", { name }), ".pf-card");

  beforeEach(() => listCatalog.mockResolvedValue(items));

  it("guests are sent to sign in", () => {
    useAuth.mockReturnValue({ currentUser: null });
    open();
    expect(currentLocation()).toMatch(/^\/home\?signin=1/);
  });

  it("lists the shop's products", async () => {
    open();
    expect(screen.getByText("Loading…")).toBeInTheDocument();
    expect(await screen.findByText("Acme · Food · ₹1,499")).toBeInTheDocument();
    expect(listCatalog).toHaveBeenCalledWith("m1");
    expect(screen.getByText("Listed")).toBeInTheDocument();
    expect(screen.getByText("LEGACY · out of stock")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "← My listings" }));
    expect(currentLocation()).toBe("/my-listings");
  });

  it("empty and failed loads", async () => {
    listCatalog.mockResolvedValueOnce([]);
    open();
    expect(await screen.findByText("No products yet.")).toBeInTheDocument();
    cleanup();
    listCatalog.mockRejectedValueOnce(new Error("Shop not found"));
    open();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Shop not found"));
  });

  it("adds a product after validation", async () => {
    createItem.mockResolvedValue({});
    uploadPetImageToFirebase.mockResolvedValue("up/new.png");
    open();
    await screen.findByText("Kibble");
    fireEvent.click(screen.getByRole("button", { name: "+ Add product" }));
    expect(screen.queryByRole("button", { name: "+ Add product" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Add product" }));
    expect(screen.getByText("Required.")).toBeInTheDocument();
    change("Product name", "Leash");
    change("Price", "-5");
    fireEvent.click(screen.getByRole("button", { name: "Add product" }));
    expect(screen.getByText("Enter a valid price.")).toBeInTheDocument();
    expect(createItem).not.toHaveBeenCalled();

    change("Price", "299");
    change("Brand", "Acme");
    change("Category", "COLLAR_LEASH");
    change("Visibility", "INACTIVE");
    change("Description", "Nylon");
    fireEvent.click(field("In stock"));
    fireEvent.change(fileInputs()[0], { target: { files: [] } }); // picker cancelled
    fireEvent.change(fileInputs()[0], { target: { files: [new File(["x"], "a.txt", { type: "text/plain" })] } });
    fireEvent.change(fileInputs()[0], { target: { files: [image("new.png")] } });
    expect(await screen.findByAltText("Product 1")).toHaveAttribute("src", "signed:up/new.png");
    expect(uploadPetImageToFirebase).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Add product" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Product added."));
    expect(createItem).toHaveBeenCalledWith("m1", {
      name: "Leash", price: "299", brand: "Acme", category: "COLLAR_LEASH", status: "INACTIVE", description: "Nylon", inStock: false, photos: [{ url: "up/new.png" }],
    });
    await waitFor(() => expect(listCatalog).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("button", { name: "+ Add product" })).toBeInTheDocument();
  });

  it("edits a product; failures keep the form; Cancel closes it", async () => {
    updateItem.mockRejectedValueOnce(new Error("Price too high")).mockResolvedValueOnce({});
    open();
    await screen.findByText("Kibble");
    fireEvent.click(within(cardOf("Kibble")).getByRole("button", { name: "Edit" }));
    expect(within(cardOf("Rope toy")).getByRole("button", { name: "Edit" })).toBeDisabled();
    expect(field("Product name")).toHaveValue("Kibble");
    expect(screen.getByAltText("Product 1")).toHaveAttribute("src", "signed:k.jpg");
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(screen.queryByAltText("Product 1")).toBeNull();
    change("Price", "1599");
    fireEvent.click(screen.getByRole("button", { name: "Save product" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Price too high"));
    fireEvent.click(screen.getByRole("button", { name: "Save product" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Product updated."));
    expect(updateItem).toHaveBeenLastCalledWith("i1", expect.objectContaining({ name: "Kibble", price: "1599", photos: [] }));

    fireEvent.click(await screen.findByRole("button", { name: "+ Add product" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("button", { name: "Add product" })).toBeNull();
  });

  it("a failed photo upload is reported", async () => {
    uploadPetImageToFirebase.mockRejectedValueOnce(new Error("")).mockRejectedValueOnce(new Error("Too big"));
    open();
    await screen.findByText("Kibble");
    fireEvent.click(screen.getByRole("button", { name: "+ Add product" }));
    fireEvent.change(fileInputs()[0], { target: { files: [image("a.png")] } });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Photo upload failed."));
    expect(await screen.findByText("+ Photo")).toBeInTheDocument();
    fireEvent.change(fileInputs()[0], { target: { files: [image("b.png")] } });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Too big"));
  });

  it("deleting asks first and reports failures", async () => {
    deleteItem.mockRejectedValueOnce(new Error("In an order")).mockResolvedValueOnce({});
    open();
    await screen.findByText("Kibble");
    const del = () => fireEvent.click(within(cardOf("Rope toy")).getByRole("button", { name: "Delete" }));
    window.confirm.mockReturnValueOnce(false);
    del();
    expect(window.confirm).toHaveBeenCalledWith('Delete "Rope toy"?');
    expect(deleteItem).not.toHaveBeenCalled();
    del();
    expect(within(cardOf("Rope toy")).getByRole("button", { name: "Deleting…" })).toBeDisabled();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("In an order"));
    del();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Product deleted."));
    expect(deleteItem).toHaveBeenLastCalledWith("i2");
  });
});
