import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NgoDirectory, NgoModal, matchesNgo } from "./NgoDirectory";
import { ServicesDirectory, matchesProvider } from "./ServicesDirectory";
import { ProviderDetailModal } from "./ProviderDetailModal";
import { useAuth } from "../../contexts/AuthContext";
import { fetchNgos } from "../../utils/Functions/ngo/ngoDirectoryApi";
import { createServiceBooking, fetchServiceProviders } from "../../utils/Functions/services/servicesApi";
import { toast } from "react-toastify";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";
import { dateInput, nextWeekday } from "../../testSupport/dates";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), success: jest.fn() } }));
jest.mock("../../components/SafeImage/SafeImage", () => ({ SafeImage: ({ src }) => (src ? <img src={src} alt="" /> : null) }));
jest.mock("../../utils/Functions/Others/resolveS3Url", () => ({ resolveS3Url: (u) => (u ? `signed:${u}` : "") }));
jest.mock("../../components/EntityReviews", () => ({ serviceType, serviceUID, onLoginRequired }) => (
  <button type="button" onClick={onLoginRequired}>{`Reviews for ${serviceType}/${serviceUID}`}</button>
));
jest.mock("../../components/LoginModal", () => ({ LoginModal: ({ isOpen }) => (isOpen ? <div role="dialog" aria-label="Sign in" /> : null) }));
jest.mock("../../utils/Functions/Api/apiClient", () => require("../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../../utils/Functions/ngo/ngoDirectoryApi", () => ({ ...jest.requireActual("../../utils/Functions/ngo/ngoDirectoryApi"), fetchNgos: jest.fn() }));
jest.mock("../../utils/Functions/services/servicesApi", () => ({
  ...jest.requireActual("../../utils/Functions/services/servicesApi"),
  fetchServiceProviders: jest.fn(),
  createServiceBooking: jest.fn(),
}));

// Shapes as returned by normalizeNgo / normalizeProvider (see their own tests).
const ngo = (uid, over = {}) => ({
  uid, name: `NGO ${uid}`, contactPerson: "", phone: "", email: "", website: "", about: "", history: "", initiatives: [], services: [], animals: [], days: [], hours: [],
  adoptionProcess: "", emergencyHelpline: false, acceptsDonations: false, payments: [], location: {}, city: "", photo: "", verified: false, ...over,
});
const provider = (uid, over = {}) => ({
  uid, name: `Pro ${uid}`, category: "Dog Walker", photo: "", about: "", experienceYears: 0, city: "", location: {}, homeService: false, phone: "", email: "",
  skills: [], petSizes: [], days: [], slots: [], languages: [], verified: false, ...over,
});
const names = () => screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);

beforeEach(() => useAuth.mockReturnValue({ currentUser: { uid: "u1" } }));

describe("NGO directory", () => {
  const ngos = [
    ngo("b", { name: "Beta Rescue", city: "Pune", animals: ["Dogs", "Cats"], services: ["Shelter"], photo: "beta.jpg" }),
    ngo("a", { name: "Alpha Care", city: "Mumbai", animals: ["Cows"], verified: true }),
    ngo("c", { name: "Gamma", about: "Bird hospital" }),
  ];

  it("matchesNgo filters by city, animal and text", () => {
    expect(matchesNgo(ngos[0], { city: " pun ", animal: "dogs", text: "shelter" })).toBe(true);
    expect(matchesNgo(ngos[0], { city: "Goa" })).toBe(false);
    expect(matchesNgo(ngos[0], { animal: "Cows" })).toBe(false);
    expect(matchesNgo(ngos[2], { text: "bird" })).toBe(true);
    expect(matchesNgo(ngos[2], { text: "fish" })).toBe(false);
  });

  it("is public: lists NGOs verified first, with a filterable animal list", async () => {
    fetchNgos.mockResolvedValue(ngos);
    useAuth.mockReturnValue({ currentUser: null });
    renderRoute(<NgoDirectory />, { url: "/ngos" });
    expect(await screen.findByRole("heading", { name: "Alpha Care" })).toBeInTheDocument();
    expect(names()).toEqual(["Alpha Care", "Beta Rescue", "Gamma"]);
    expect(screen.getByText("Pune · Dogs, Cats")).toBeInTheDocument();
    expect(screen.getByText("✓ Verified")).toBeInTheDocument();
    expect(screen.getByRole("img")).toHaveAttribute("src", "signed:beta.jpg");
    expect(Array.from(screen.getByLabelText("Animals").options).map((o) => o.textContent)).toEqual(["Any", "Cats", "Cows", "Dogs"]);

    fireEvent.change(screen.getByLabelText("Animals"), { target: { value: "Cats" } });
    expect(names()).toEqual(["Beta Rescue"]);
    fireEvent.change(screen.getByLabelText("City"), { target: { value: "Delhi" } });
    expect(screen.getByText("No NGOs match.")).toBeInTheDocument();
  });

  it("text search", async () => {
    fetchNgos.mockResolvedValue(ngos);
    renderRoute(<NgoDirectory />, { url: "/ngos" });
    await screen.findByRole("heading", { name: "Gamma" });
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "bird" } });
    expect(names()).toEqual(["Gamma"]);
  });

  it("load failure", async () => {
    fetchNgos.mockRejectedValue(new Error("down"));
    renderRoute(<NgoDirectory />, { url: "/ngos" });
    expect(await screen.findByText("We couldn't load NGOs.")).toBeInTheDocument();
  });

  it("opens an NGO; writing a review as a guest asks to sign in", async () => {
    fetchNgos.mockResolvedValue(ngos);
    renderRoute(<NgoDirectory />, { url: "/ngos" });
    fireEvent.click(await screen.findByRole("heading", { name: "Beta Rescue" }));
    expect(screen.getByRole("dialog", { name: "Beta Rescue" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reviews for ngo/b" }));
    expect(screen.queryByRole("dialog", { name: "Beta Rescue" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "Sign in" })).toBeInTheDocument();
  });

  it("the NGO modal shows everything an adopter or donor needs", () => {
    const onClose = jest.fn();
    render(
      <NgoModal
        onClose={onClose}
        ngo={ngo("n", {
          name: "Paws Trust", verified: true, about: "We rescue", services: ["Shelter"], animals: ["Dogs"], initiatives: ["Sterilisation"], contactPerson: "Asha", phone: "99",
          email: "a@x.org", emergencyHelpline: true, location: { address: "1 Lane", city: "Pune", zip: "411001" }, website: "paws.org", acceptsDonations: true, payments: ["UPI"],
          adoptionProcess: "Home visit first", photo: "p.jpg",
        })}
      />
    );
    const d = within(screen.getByRole("dialog", { name: "Paws Trust" }));
    expect(d.getByText("NGO · ✓ Verified")).toBeInTheDocument();
    ["We rescue", "Shelter", "Dogs", "Sterilisation", "Contact person: Asha", "Phone: 99", "Email: a@x.org", "Emergency helpline available", "1 Lane, Pune, 411001", "Home visit first"].forEach((t) =>
      expect(d.getByText(t)).toBeInTheDocument()
    );
    expect(d.getByText("This NGO accepts donations (UPI). Contact them to give.")).toBeInTheDocument();
    expect(d.getByRole("link", { name: "Website" })).toHaveAttribute("href", "https://paws.org/");
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByRole("presentation"));
    fireEvent.click(d.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("a bare NGO shows only what it has", () => {
    const unsafe = ["javascript", "x"].join(":"); // built so the linter doesn't flag a script URL
    render(<NgoModal ngo={ngo("n", { name: "Bare", acceptsDonations: true, website: unsafe })} onClose={jest.fn()} />);
    const d = within(screen.getByRole("dialog", { name: "Bare" }));
    expect(d.getByText("This NGO accepts donations. Contact them to give.")).toBeInTheDocument();
    expect(d.queryByRole("link")).toBeNull();
    expect(d.queryByRole("heading", { name: "Adoption" })).toBeNull();
    fireEvent.keyDown(window, { key: "Enter" });
    cleanup();
    render(<NgoModal ngo={null} onClose={jest.fn()} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("pet services directory", () => {
  const providers = [
    provider("w", { name: "Walkies", city: "Pune", experienceYears: 3, skills: ["Leash training"] }),
    provider("g", { name: "Groom Van", category: "Grooming Van", verified: true, photo: "van.jpg" }),
    provider("x", { name: "Xotic", category: "Bird Sitter", about: "Parrots" }),
  ];
  const open = () => renderRoute(<ServicesDirectory />, { url: "/services" });

  beforeEach(() => fetchServiceProviders.mockResolvedValue(providers));

  it("matchesProvider filters by category, city and text", () => {
    expect(matchesProvider(providers[0], { category: "Dog Walker", city: "pu", text: "leash" })).toBe(true);
    expect(matchesProvider(providers[0], { category: "Grooming Van" })).toBe(false);
    expect(matchesProvider(providers[0], { city: "Goa" })).toBe(false);
    expect(matchesProvider(providers[2], { text: "parrot" })).toBe(true);
    expect(matchesProvider(providers[2], { text: "cats" })).toBe(false);
  });

  it("guests are sent to sign in", () => {
    useAuth.mockReturnValue({ currentUser: null });
    open();
    expect(currentLocation()).toMatch(/^\/home\?signin=1/);
    expect(fetchServiceProviders).not.toHaveBeenCalled();
  });

  it("lists providers verified first; unknown categories join the filter", async () => {
    open();
    expect(await screen.findByRole("heading", { name: "Groom Van" })).toBeInTheDocument();
    expect(names()).toEqual(["Groom Van", "Walkies", "Xotic"]);
    expect(screen.getByText("Pune · 3 yrs exp.")).toBeInTheDocument();
    expect(Array.from(screen.getByLabelText("Service").options).map((o) => o.textContent)).toEqual(["All services", "Grooming Van", "Dog Walker", "Dog Trainer", "Bird Sitter"]);
    fireEvent.change(screen.getByLabelText("Service"), { target: { value: "Bird Sitter" } });
    expect(names()).toEqual(["Xotic"]);
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "nope" } });
    expect(screen.getByText("No providers match. Try another service or city.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("City"), { target: { value: "x" } });
    expect(screen.getByText("No providers match. Try another service or city.")).toBeInTheDocument();
  });

  it("load failure", async () => {
    fetchServiceProviders.mockRejectedValue(new Error("down"));
    open();
    expect(await screen.findByText("We couldn't load service providers.")).toBeInTheDocument();
  });

  it("opens a provider and closes it", async () => {
    open();
    fireEvent.click(await screen.findByRole("heading", { name: "Walkies" }));
    expect(screen.getByRole("dialog", { name: "Walkies" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("provider details and booking", () => {
  const full = provider("p", {
    name: "Groom Van", category: "Grooming Van", verified: true, about: "Mobile spa", experienceYears: 5, city: "Pune", homeService: true, phone: "99", email: "g@x.org",
    skills: ["Bath"], petSizes: ["Small"], days: ["Mon"], slots: ["AM"], languages: ["Hindi"],
  });
  const show = (p = full, onClose = jest.fn()) => {
    const view = render(<ProviderDetailModal provider={p} onClose={onClose} />);
    return { onClose, rerender: view.rerender };
  };
  const day = dateInput(nextWeekday(1, 2));

  it("shows the provider's details", () => {
    show();
    const d = within(screen.getByRole("dialog", { name: "Groom Van" }));
    ["Grooming Van · ✓ Verified", "Mobile spa", "5 years of experience", "Based in Pune", "Comes to your home", "Phone: 99", "Email: g@x.org", "Bath", "Small", "Mon", "AM", "Hindi"].forEach((t) =>
      expect(d.getByText(t)).toBeInTheDocument()
    );
    expect(d.getByRole("button", { name: "Reviews for services/p" })).toBeInTheDocument();
  });

  it("sends a booking request once a date and time are chosen", async () => {
    createServiceBooking.mockResolvedValue({});
    const { onClose } = show();
    const send = screen.getByRole("button", { name: "Send booking request" });
    expect(send).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: day } });
    fireEvent.change(screen.getByLabelText("Time"), { target: { value: "10:00" } });
    fireEvent.change(screen.getByLabelText("Notes for the provider (optional)"), { target: { value: "Shy dog" } });
    fireEvent.click(send);
    expect(screen.getByRole("button", { name: "Sending…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Close" })).toBeDisabled();
    fireEvent.keyDown(window, { key: "Escape" }); // ignored while sending
    fireEvent.click(screen.getByRole("presentation"));
    expect(onClose).not.toHaveBeenCalled();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(createServiceBooking).toHaveBeenCalledWith(full, { date: day, time: "10:00", notes: "Shy dog" });
    expect(toast.success).toHaveBeenCalledWith("Booking request sent. The provider will confirm — see My Bookings.");
  });

  it("a failed request is reported and the form stays", async () => {
    createServiceBooking.mockRejectedValue(new Error("Provider unavailable"));
    const { onClose } = show();
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: day } });
    fireEvent.change(screen.getByLabelText("Time"), { target: { value: "08:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Send booking request" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Provider unavailable"));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Time")).toHaveValue("08:00");
  });

  it("switching provider clears the form; Escape and the backdrop close it", () => {
    const { onClose, rerender } = show();
    fireEvent.change(screen.getByLabelText("Time"), { target: { value: "08:00" } });
    rerender(<ProviderDetailModal provider={provider("q", { name: "Other" })} onClose={onClose} />);
    expect(screen.getByLabelText("Time")).toHaveValue("");
    expect(screen.queryByText("Comes to your home")).toBeNull();
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByRole("presentation"));
    expect(onClose).toHaveBeenCalledTimes(2);
    rerender(<ProviderDetailModal provider={null} onClose={onClose} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
