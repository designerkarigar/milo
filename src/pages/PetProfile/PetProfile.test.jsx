import React from "react";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { PetProfilePage } from "./PetProfile";
import { useAuth } from "../../contexts/AuthContext";
import { getPetById } from "../../utils/Functions/Pets/getPetById";
import { deletePet, updatePetDetails } from "../../utils/Functions/Pets/petsApi";
import { setMatchingDiscovery } from "../../utils/Functions/Match/matchApi";
import { toast } from "react-toastify";
import { currentLocation, currentLocationState, renderRoute } from "../../testSupport/renderRoute";
import { StaticMediaBaseUrl } from "../../utils/Constants/Url";

const cdnBase = StaticMediaBaseUrl.endsWith("/") ? StaticMediaBaseUrl : `${StaticMediaBaseUrl}/`;

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), success: jest.fn() } }));
jest.mock("../../components/PetLookupDatalists", () => ({ PetLookupDatalists: () => null, PET_BREED_LIST_ID: "breeds", PET_TYPE_LIST_ID: "types" }));
jest.mock("../../components/LoginModal", () => ({ LoginModal: ({ isOpen }) => (isOpen ? <div role="dialog" aria-label="Sign in" /> : null) }));
jest.mock("../../components/ReportUser/ReportUserButton", () => ({ ReportUserButton: ({ userName, label }) => <button type="button">{`${label}: ${userName}`}</button> }));
jest.mock("../../utils/Functions/Pets/getPetById", () => ({ getPetById: jest.fn() }));
jest.mock("../../utils/Functions/Match/matchApi", () => ({ setMatchingDiscovery: jest.fn() }));
jest.mock("../../utils/Functions/Api/apiClient", () => require("../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../../utils/Functions/Pets/petsApi", () => ({ ...jest.requireActual("../../utils/Functions/Pets/petsApi"), deletePet: jest.fn(), updatePetDetails: jest.fn() }));

const PATH = "/pet/:petId";
const myPet = {
  uid: "p1", userName: "asha", name: "Bruno", petType: "Dog", breed: "Beagle", breedCategory: "Hound", origin: "UK",
  avgMass: "10kg", lifespan: "12y", info: "Loves walks", availableForAdoption: false, matchingDiscoveryEnabled: false, profilePhoto: "https://img/b.jpg",
};
const open = (opts = {}) => renderRoute(<PetProfilePage />, { url: "/pet/p1", path: PATH, ...opts });

beforeEach(() => {
  localStorage.setItem("username", "asha");
  useAuth.mockReturnValue({ currentUser: { uid: "u1" } });
  getPetById.mockResolvedValue(myPet);
  window.confirm = jest.fn(() => true);
});

afterEach(() => localStorage.clear());

describe("guests", () => {
  it("see a sign-in prompt instead of the pet", async () => {
    useAuth.mockReturnValue({ currentUser: null });
    open();
    expect(await screen.findByRole("heading", { name: "Sign in to see this pet" })).toBeInTheDocument();
    expect(getPetById).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByRole("dialog", { name: "Sign in" })).toBeInTheDocument();
  });
});

describe("owner", () => {
  it("sees the pet's details with edit controls", async () => {
    open();
    expect(await screen.findByRole("heading", { name: "Bruno" })).toBeInTheDocument();
    expect(getPetById).toHaveBeenCalledWith("p1");
    ["Dog", "Beagle", "Hound", "UK", "10kg", "12y", "Loves walks"].forEach((v) => expect(screen.getByText(v)).toBeInTheDocument());
    expect(screen.getByRole("img", { name: "Bruno" })).toHaveAttribute("src", "https://img/b.jpg");
    expect(screen.getByRole("button", { name: "Edit Breed" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Report owner/ })).toBeNull();
  });

  it("a raw (private) S3 URL in profilePhoto/photos is rewritten to the CDN, not rendered as-is", async () => {
    getPetById.mockResolvedValue({
      ...myPet,
      profilePhoto: "https://s3.ap-south-1.amazonaws.com/milo-s3-bucket-25/p1/cover.jpg",
    });
    open();
    const src = await screen.findByRole("img", { name: "Bruno" }).then((img) => img.getAttribute("src"));
    expect(src).not.toContain("s3.ap-south-1.amazonaws.com");
    expect(src).toBe(`${cdnBase}p1/cover.jpg`);
  });

  it("edits every field and saves, then returns to My Pets", async () => {
    updatePetDetails.mockResolvedValue({ uid: "p1" });
    open();
    await screen.findByRole("heading", { name: "Bruno" });

    fireEvent.click(screen.getByRole("button", { name: "Edit name" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Pet name" }), { target: { value: "Bruno II" } });
    fireEvent.click(screen.getByRole("button", { name: "Edit Breed" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Breed" }), { target: { value: "Lab" } });
    fireEvent.click(screen.getByRole("button", { name: "Edit Available for Adoption" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Available for Adoption" }), { target: { value: "yes" } });
    fireEvent.click(screen.getByRole("button", { name: "Edit about" }));
    fireEvent.change(screen.getByRole("textbox", { name: "About" }), { target: { value: "Calm" } });

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(currentLocation()).toBe("/my-pets"));
    expect(updatePetDetails).toHaveBeenCalledWith("p1", expect.objectContaining({ name: "Bruno II", breed: "Lab", availableForAdoption: true, description: "Calm", info: "Calm" }));
    expect(toast.success).toHaveBeenCalledWith("Pet details saved.");
  });

  it("a failed save keeps the form and shows the error", async () => {
    updatePetDetails.mockRejectedValue(new Error("We couldn't save your pet's details."));
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    expect(await screen.findByText("We couldn't save your pet's details.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("toggles matching visibility", async () => {
    setMatchingDiscovery.mockResolvedValue({});
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Show in matching" }));
    expect(await screen.findByRole("button", { name: "Hide from matching" })).toBeInTheDocument();
    expect(setMatchingDiscovery).toHaveBeenCalledWith("p1", true);
    expect(toast.success).toHaveBeenCalledWith("Your pet now appears in matching.");
    fireEvent.click(screen.getByRole("button", { name: "Hide from matching" }));
    expect(await screen.findByRole("button", { name: "Show in matching" })).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith("Your pet is hidden from matching.");
  });

  it("a stale matching flag re-reads the pet; other errors are shown", async () => {
    setMatchingDiscovery.mockRejectedValueOnce(new Error("You already have same preference")).mockRejectedValueOnce(new Error("Matching down"));
    getPetById.mockResolvedValueOnce(myPet).mockResolvedValueOnce({ ...myPet, matchingDiscoveryEnabled: true });
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Show in matching" }));
    fireEvent.click(await screen.findByRole("button", { name: "Hide from matching" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Matching down"));
    expect(getPetById).toHaveBeenCalledTimes(2);
  });

  it("delete asks first, then removes the pet and replaces the history entry", async () => {
    window.confirm.mockReturnValueOnce(false);
    deletePet.mockResolvedValue();
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Delete pet" }));
    expect(window.confirm).toHaveBeenCalledWith("Delete Bruno? This removes the profile and can't be undone.");
    expect(deletePet).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete pet" }));
    await waitFor(() => expect(currentLocation()).toBe("/my-pets"));
    expect(deletePet).toHaveBeenCalledWith("p1");
    expect(toast.success).toHaveBeenCalledWith("Pet deleted.");
  });

  it("a failed delete re-enables the controls", async () => {
    deletePet.mockRejectedValue(new Error("We couldn't delete this pet."));
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Delete pet" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("We couldn't delete this pet."));
    expect(screen.getByRole("button", { name: "Delete pet" })).toBeEnabled();
  });

  it("back goes to My Pets", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Back" }));
    expect(currentLocation()).toBe("/my-pets");
    expect(currentLocationState()).toBeNull();
  });

  it("an unnamed pet with no description uses friendly defaults", async () => {
    getPetById.mockResolvedValue({ uid: "p1", userName: "asha", photos: [{ url: "https://img/first.jpg" }] });
    window.confirm.mockReturnValue(false);
    open();
    expect(await screen.findByRole("heading", { name: "Your Pet" })).toBeInTheDocument();
    expect(screen.getByText("Tap pencil icon to add details.")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Pet" })).toHaveAttribute("src", "https://img/first.jpg");
    fireEvent.click(screen.getByRole("button", { name: "Delete pet" }));
    expect(window.confirm).toHaveBeenCalledWith("Delete this pet? This removes the profile and can't be undone.");
  });
});

describe("someone else's pet", () => {
  it("is read-only with a report option; back returns to where they came from", async () => {
    getPetById.mockResolvedValue({ ...myPet, userName: "ravi", photos: ["https://img/s.jpg"], profilePhoto: "" });
    open({ history: ["/match-making"] });
    expect(await screen.findByRole("heading", { name: "Bruno" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Edit/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete pet" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Show in matching" })).toBeNull();
    expect(screen.getByRole("img", { name: "Bruno" })).toHaveAttribute("src", "https://img/s.jpg");
    expect(screen.getByRole("button", { name: "Report owner: ravi" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    await waitFor(() => expect(currentLocation()).toBe("/match-making"));
  });

  it("navigation state can force read-only on my own pet", async () => {
    renderRoute(<PetProfilePage />, { url: "/pet/p1", path: PATH });
    await screen.findByRole("button", { name: "Edit Breed" });
    cleanup();
    // MemoryRouter takes location objects too, which is how state is passed in.
    renderRoute(<PetProfilePage />, { url: { pathname: "/pet/p1", state: { readOnly: true } }, path: PATH });
    expect(await screen.findByRole("heading", { name: "Bruno" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit Breed" })).toBeNull();
  });
});

describe("missing pet", () => {
  it("shows not found with a way back; load errors land there too", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    getPetById.mockResolvedValueOnce(null);
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Back to My Pets" }));
    expect(currentLocation()).toBe("/my-pets");
    cleanup();
    getPetById.mockRejectedValueOnce(new Error("down"));
    open();
    expect(await screen.findByRole("heading", { name: "Pet not found" })).toBeInTheDocument();
  });

  it("a broken photo falls back to the default avatar", async () => {
    open();
    const photo = await screen.findByRole("img", { name: "Bruno" });
    fireEvent.error(photo);
    expect(photo.getAttribute("src")).not.toBe("https://img/b.jpg");
  });
});
