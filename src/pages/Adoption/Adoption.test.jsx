import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Adopt, matchesPet, petPhotoUrl } from "./Adopt";
import { AdoptionRequests } from "./AdoptionRequests";
import { useAuth } from "../../contexts/AuthContext";
import { AdoptionUnavailableError, fetchAdoptablePets, fetchPetSummary, listAdoptionRequests, requestAdoption, updateAdoptionStatus } from "../../utils/Functions/Adoption/adoptionApi";
import { toast } from "react-toastify";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";
import { containerOf } from "../../testSupport/dom";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn() } }));
jest.mock("../../utils/Functions/Others/resolveS3Url", () => ({ resolveS3Url: (u) => `resolved:${u}` }));
jest.mock("../../utils/Functions/Api/apiClient", () => require("../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../../utils/Functions/Adoption/adoptionApi", () => {
  const actual = jest.requireActual("../../utils/Functions/Adoption/adoptionApi");
  return { ...actual, fetchAdoptablePets: jest.fn(), requestAdoption: jest.fn(), listAdoptionRequests: jest.fn(), updateAdoptionStatus: jest.fn(), fetchPetSummary: jest.fn() };
});

const PETS = [
  { uid: "p1", name: "Bruno", petType: "Dog", breed: "Labrador", location: { city: "Pune" }, profilePhoto: "b.jpg", description: "Friendly", gender: "Male" },
  { uid: "p2", name: "", petType: "Cat", breed: "Persian", photos: [{}, { url: "c.jpg" }] },
];

beforeEach(() => {
  useAuth.mockReturnValue({ currentUser: { uid: "u1" } });
  fetchAdoptablePets.mockResolvedValue(PETS);
  fetchPetSummary.mockImplementation((id) => Promise.resolve(PETS.find((p) => p.uid === id) || null));
});

describe("helpers", () => {
  it("photo from profile photo or the first usable photo", () => {
    expect(petPhotoUrl(PETS[0])).toBe("resolved:b.jpg");
    expect(petPhotoUrl(PETS[1])).toBe("resolved:c.jpg");
    expect(petPhotoUrl(null)).toBe("");
  });

  it("filters by type and free text", () => {
    expect(matchesPet(PETS[0], { petType: "dog", text: "pune" })).toBe(true);
    expect(matchesPet(PETS[0], { petType: "Cat", text: "" })).toBe(false);
    expect(matchesPet(PETS[1], { text: "persian" })).toBe(true);
    expect(matchesPet(PETS[1], { text: "lab" })).toBe(false);
  });
});

describe("Adopt page", () => {
  const openAdopt = () => renderRoute(<Adopt />, { url: "/adopt" });

  it("guests are sent to sign in", () => {
    useAuth.mockReturnValue({ currentUser: null });
    openAdopt();
    expect(currentLocation()).toMatch(/^\/home\?signin=1/);
  });

  it("lists adoptable pets with filters", async () => {
    openAdopt();
    expect(await screen.findByRole("heading", { name: "Bruno" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Unnamed" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Pet type"), { target: { value: "Cat" } });
    expect(screen.queryByRole("heading", { name: "Bruno" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "zzz" } });
    expect(screen.getByText("No pets are listed for adoption right now.")).toBeInTheDocument();
  });

  it("load failure", async () => {
    fetchAdoptablePets.mockRejectedValue(new Error("x"));
    openAdopt();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("We couldn't load pets for adoption."));
    expect(screen.getByText("No pets are listed for adoption right now.")).toBeInTheDocument();
  });

  it("sends a request with a message and marks the pet", async () => {
    requestAdoption.mockResolvedValue({});
    openAdopt();
    fireEvent.click(await screen.findByRole("heading", { name: "Bruno" }));
    const modal = screen.getByRole("dialog");
    expect(within(modal).getByRole("heading", { name: "Adopt Bruno" })).toBeInTheDocument();
    expect(within(modal).getByText("Friendly")).toBeInTheDocument();
    expect(within(modal).getByText("Lives in Pune")).toBeInTheDocument();
    fireEvent.change(within(modal).getByLabelText("Message to the owner"), { target: { value: "I have a garden" } });
    fireEvent.click(within(modal).getByRole("button", { name: "Send adoption request" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(requestAdoption).toHaveBeenCalledWith("p1", "I have a garden");
    expect(toast.success).toHaveBeenCalledWith("Request sent. Bruno's owner will get back to you.");
    expect(screen.getByText("Request sent")).toBeInTheDocument();
  });

  it("request failures keep the modal open; a missing route says 'coming soon'", async () => {
    requestAdoption.mockRejectedValueOnce(new AdoptionUnavailableError()).mockRejectedValueOnce(new Error("Already requested"));
    openAdopt();
    fireEvent.click(await screen.findByRole("heading", { name: "Unnamed" }));
    expect(screen.getByRole("heading", { name: "Adopt this pet" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Send adoption request" }));
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith("Adoption requests are coming soon — please check back."));
    fireEvent.click(screen.getByRole("button", { name: "Send adoption request" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Already requested"));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("links to my adoption requests", async () => {
    openAdopt();
    fireEvent.click(screen.getByRole("button", { name: "My adoption requests" }));
    expect(currentLocation()).toBe("/adoption-requests");
  });
});

describe("Adoption requests page", () => {
  const openRequests = (url = "/adoption-requests") => renderRoute(<AdoptionRequests />, { url, path: "/adoption-requests" });
  const card = (name) => containerOf(screen.getByRole("heading", { name }), ".mr-card");

  it("adopter view: my requests with pet details; withdraw while pending or accepted", async () => {
    listAdoptionRequests.mockResolvedValue([
      { uid: "r1", petId: "p1", status: "PENDING", message: "Please", createdAt: Date.UTC(2026, 11, 1) },
      { uid: "r2", petId: "gone", status: "REJECTED" },
    ]);
    updateAdoptionStatus.mockResolvedValue({});
    openRequests();
    expect(await screen.findByRole("heading", { name: "Bruno" })).toBeInTheDocument();
    expect(listAdoptionRequests).toHaveBeenCalledWith("requested");
    expect(within(card("Bruno")).getByText("Labrador · Pune")).toBeInTheDocument();
    expect(within(card("Bruno")).getByText(/^Your request · /)).toBeInTheDocument();
    expect(within(card("Bruno")).getByText("“Please”")).toBeInTheDocument();
    expect(within(card("A pet")).getByText("Declined")).toBeInTheDocument();
    expect(within(card("A pet")).queryByRole("button", { name: "Withdraw" })).toBeNull();
    fireEvent.click(within(card("Bruno")).getByRole("button", { name: "Withdraw" }));
    await waitFor(() => expect(updateAdoptionStatus).toHaveBeenCalledWith("r1", "WITHDRAWN"));
    expect(toast.success).toHaveBeenCalledWith("Request withdrawn.");
  });

  it("owner view (?tab=received): accept or decline pending requests", async () => {
    listAdoptionRequests.mockResolvedValue([{ uid: "r1", petId: "p1", status: "PENDING", requestedBy: "asha" }, { uid: "r2", petId: "p2", status: "ACCEPTED", requestedBy: "bob" }]);
    updateAdoptionStatus.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("Not your pet"));
    openRequests("/adoption-requests?tab=received");
    expect(await screen.findByText("From asha")).toBeInTheDocument();
    expect(listAdoptionRequests).toHaveBeenCalledWith("received");
    expect(screen.getByRole("tab", { name: "Requests for my pets" })).toHaveAttribute("aria-selected", "true");
    expect(within(card("A pet")).queryByRole("button", { name: "Accept" })).toBeNull();
    fireEvent.click(within(card("Bruno")).getByRole("button", { name: "Accept" }));
    await waitFor(() => expect(updateAdoptionStatus).toHaveBeenCalledWith("r1", "ACCEPTED"));
    expect(toast.success).toHaveBeenCalledWith("Request accepted. Contact the adopter to arrange the next steps.");
    fireEvent.click(await within(card("Bruno")).findByRole("button", { name: "Decline" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Not your pet"));
  });

  it("empty states per tab, tab switching, and browse link", async () => {
    listAdoptionRequests.mockResolvedValue([]);
    openRequests();
    expect(await screen.findByText("You haven't asked to adopt a pet yet.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Requests for my pets" }));
    expect(await screen.findByText("No one has asked to adopt your pets yet.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "← Browse pets" }));
    expect(currentLocation()).toBe("/adopt");
  });

  it("route not deployed → coming soon; other errors are reported", async () => {
    listAdoptionRequests.mockRejectedValueOnce(new AdoptionUnavailableError());
    openRequests();
    expect(await screen.findByText("Adoption requests are coming soon — please check back.")).toBeInTheDocument();
    listAdoptionRequests.mockRejectedValueOnce(new Error("down"));
    fireEvent.click(screen.getByRole("tab", { name: "Requests for my pets" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("down"));
  });
});
