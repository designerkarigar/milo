import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { ActivistsDirectory } from "./ActivistsDirectory";
import { useAuth } from "../../contexts/AuthContext";
import { fetchActivists } from "../../utils/Functions/activists/activistsDirectoryApi";
import { renderRoute } from "../../testSupport/renderRoute";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("../../components/SafeImage/SafeImage", () => ({ SafeImage: ({ src }) => (src ? <img src={src} alt="" /> : null) }));
jest.mock("../../utils/Functions/Others/resolveS3Url", () => ({ resolveS3Url: (u) => (u ? `signed:${u}` : "") }));
jest.mock("../../components/LoginModal", () => ({ LoginModal: ({ isOpen }) => (isOpen ? <div role="dialog" aria-label="Sign in" /> : null) }));
jest.mock("../../utils/Functions/Api/apiClient", () => require("../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../../utils/Functions/activists/activistsDirectoryApi", () => ({ ...jest.requireActual("../../utils/Functions/activists/activistsDirectoryApi"), fetchActivists: jest.fn() }));

// The shape normalizeActivist returns (see its own tests).
const activist = (uid, over = {}) => ({
  uid, name: `Activist ${uid}`, about: "", experience: "", animals: [], skills: [], availability: [], transport: [], emergency: false, phone: "", email: "", city: "", photo: "", verified: true, ...over,
});
const activists = [
  activist("z", { name: "Zara", city: "Pune", animals: ["Dogs", "Cats"], emergency: true, photo: "z.jpg", skills: ["First aid"] }),
  activist("a", { name: "Arjun", city: "Mumbai", animals: ["Birds"] }),
];
const names = () => screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
const open = () => renderRoute(<ActivistsDirectory />, { url: "/activists" });
const signedIn = (yes) => useAuth.mockReturnValue({ currentUser: yes ? { uid: "u1" } : null });

beforeEach(() => {
  signedIn(true);
  fetchActivists.mockResolvedValue(activists);
});

it("lists verified activists by name with an animal filter", async () => {
  open();
  expect(screen.getByText("Loading…")).toBeInTheDocument();
  expect(await screen.findByRole("heading", { name: "Zara" })).toBeInTheDocument();
  expect(fetchActivists).toHaveBeenCalledWith({ signedIn: true });
  expect(names()).toEqual(["Arjun", "Zara"]);
  expect(screen.getByText("Pune · Dogs, Cats")).toBeInTheDocument();
  expect(screen.getByText("Emergency responder")).toBeInTheDocument();
  expect(screen.getByRole("img")).toHaveAttribute("src", "signed:z.jpg");
  expect(Array.from(screen.getByLabelText("Animals").options).map((o) => o.textContent)).toEqual(["Any", "Birds", "Cats", "Dogs"]);

  fireEvent.change(screen.getByLabelText("Animals"), { target: { value: "Cats" } });
  expect(names()).toEqual(["Zara"]);
  fireEvent.change(screen.getByLabelText("Animals"), { target: { value: "" } });
  fireEvent.change(screen.getByLabelText("Search"), { target: { value: "first aid" } });
  expect(names()).toEqual(["Zara"]);
  fireEvent.change(screen.getByLabelText("City"), { target: { value: "Delhi" } });
  expect(screen.getByText("No activists match.")).toBeInTheDocument();
});

it("no activists yet", async () => {
  fetchActivists.mockResolvedValue([]);
  open();
  expect(await screen.findByText("No verified activists yet.")).toBeInTheDocument();
});

it("members see contact details", async () => {
  fetchActivists.mockResolvedValue([
    activist("z", { name: "Zara", city: "Pune", about: "Street dogs", experience: "5 years", animals: ["Dogs"], skills: ["First aid"], availability: ["Weekends"], transport: ["Bike", "Car"], emergency: true, phone: "99", email: "z@x.org" }),
    activist("q", { name: "Quiet" }),
  ]);
  open();
  fireEvent.click(await screen.findByRole("heading", { name: "Zara" }));
  const d = within(screen.getByRole("dialog", { name: "Zara" }));
  ["Rescue activist · ✓ Verified · Pune", "Street dogs", "5 years", "Dogs", "First aid", "Weekends", "Responds to emergencies", "Gets around by: Bike, Car"].forEach((t) => expect(d.getByText(t)).toBeInTheDocument());
  expect(d.getByRole("link", { name: "99" })).toHaveAttribute("href", "tel:99");
  expect(d.getByRole("link", { name: "z@x.org" })).toHaveAttribute("href", "mailto:z@x.org");
  fireEvent.keyDown(window, { key: "Enter" });
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();

  fireEvent.click(screen.getByRole("heading", { name: "Quiet" }));
  const q = within(screen.getByRole("dialog", { name: "Quiet" }));
  expect(q.getByText("Rescue activist · ✓ Verified")).toBeInTheDocument();
  expect(q.getByText("No contact details shared.")).toBeInTheDocument();
  expect(q.queryByRole("heading", { name: "Animals" })).toBeNull();
  fireEvent.click(screen.getByRole("presentation"));
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(screen.getByRole("heading", { name: "Quiet" }));
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("guests browse the public list and must sign in for contact details", async () => {
  signedIn(false);
  fetchActivists.mockResolvedValue([activist("z", { name: "Zara", phone: "99" })]);
  open();
  fireEvent.click(await screen.findByRole("heading", { name: "Zara" }));
  expect(fetchActivists).toHaveBeenCalledWith({ signedIn: false });
  expect(screen.queryByRole("link", { name: "99" })).toBeNull();
  fireEvent.click(within(screen.getByRole("dialog", { name: "Zara" })).getByRole("button", { name: "Sign in" }));
  expect(screen.queryByRole("dialog", { name: "Zara" })).toBeNull();
  expect(screen.getByRole("dialog", { name: "Sign in" })).toBeInTheDocument();
});

it("when the public route is missing, guests are asked to sign in", async () => {
  signedIn(false);
  fetchActivists.mockRejectedValue({ response: { status: 403, data: { message: "Missing Authentication Token" } } });
  open();
  expect(await screen.findByText("Sign in to browse rescue activists.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect(screen.getByRole("dialog", { name: "Sign in" })).toBeInTheDocument();
});

it("other failures", async () => {
  fetchActivists.mockRejectedValue(new Error("down"));
  open();
  expect(await screen.findByText("We couldn't load rescue activists.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Sign in" })).toBeNull();
});

it("a response that arrives after leaving the page is ignored", async () => {
  let reject;
  fetchActivists.mockReturnValue(new Promise((_, r) => (reject = r)));
  const errors = jest.spyOn(console, "error").mockImplementation(() => {});
  const { unmount } = open();
  unmount();
  reject(new Error("late"));
  await waitFor(() => expect(errors).not.toHaveBeenCalled());
  errors.mockRestore();
});
