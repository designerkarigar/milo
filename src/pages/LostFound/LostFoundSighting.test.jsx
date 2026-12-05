import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { LostFoundSightingPage } from "./LostFoundSighting";
import { useAuth } from "../../contexts/AuthContext";
import { createSighting } from "../../utils/Functions/LostFound/sightingsApi";
import { fetchLostAndFoundById } from "../../utils/Functions/LostFound/lostAndFoundApi";
import { uploadPetImageToFirebase } from "../../utils/Functions/Pets/uploadPetImageToFirebase";
import { toast } from "react-toastify";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";
import { fieldOf, fileInputs } from "../../testSupport/dom";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("../../utils/Functions/Others/resolveS3Url", () => ({ resolveS3UrlForDisplay: (u) => u, parseAwsS3HttpUrlToObjectKey: () => "" }));
jest.mock("../../utils/Functions/LostFound/sightingsApi", () => ({ createSighting: jest.fn() }));
jest.mock("../../utils/Functions/LostFound/lostAndFoundApi", () => ({ fetchLostAndFoundById: jest.fn() }));
jest.mock("../../utils/Functions/Pets/uploadPetImageToFirebase", () => ({ uploadPetImageToFirebase: jest.fn() }));

const ME = { uid: "u1", email: "me@x.com", phoneNumber: "+919876543210" };
const open = () => renderRoute(<LostFoundSightingPage />, { url: "/lost-found/l1/sighting", path: "/lost-found/:reportId/sighting" });
const input = (label) => fieldOf(screen.getByText(label), ".sight-field");
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Launch sighting 🚀" }));

beforeEach(() => {
  useAuth.mockReturnValue({ currentUser: ME });
  fetchLostAndFoundById.mockResolvedValue({ uid: "l1", status: "LOST" });
  createSighting.mockResolvedValue({});
  URL.createObjectURL = jest.fn(() => "blob:preview");
  URL.revokeObjectURL = jest.fn();
  navigator.geolocation = { getCurrentPosition: (ok) => ok({ coords: { latitude: 18.5, longitude: 73.8 } }) };
});

afterEach(() => {
  delete navigator.geolocation;
});

it("guests are sent to sign in", () => {
  useAuth.mockReturnValue({ currentUser: null });
  open();
  expect(currentLocation()).toMatch(/^\/home\?signin=1/);
});

it("reunited reports don't accept sightings", async () => {
  fetchLostAndFoundById.mockResolvedValue({ uid: "l1", status: "REUNITED" });
  open();
  await waitFor(() => expect(currentLocation()).toBe("/lost-found/l1"));
  expect(toast.info).toHaveBeenCalledWith("This pet has already been marked as reunited — new sightings are closed.");
});

it("prefills now and the current location", async () => {
  open();
  await waitFor(() => expect(input("Latitude")).toHaveValue("18.5"));
  expect(input("Longitude")).toHaveValue("73.8");
  expect(input("Seen at").value).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
});

it("needs a landmark and numeric coordinates", async () => {
  open();
  await waitFor(() => expect(input("Latitude")).toHaveValue("18.5"));
  submit();
  expect(toast.warning).toHaveBeenCalledWith("Please provide address/landmark.");
  fireEvent.change(input("Latitude"), { target: { value: "north" } });
  submit();
  expect(toast.warning).toHaveBeenCalledWith("Please provide valid lat/long.");
  fireEvent.change(input("Latitude"), { target: { value: "  " } }); // Number("  ") is 0 — must not save at 0,0
  submit();
  expect(toast.warning).toHaveBeenCalledTimes(3);
  expect(toast.warning).toHaveBeenLastCalledWith("Please provide valid lat/long.");
  expect(createSighting).not.toHaveBeenCalled();
});

it("submits a sighting with photo and opted-in contact, then returns to the report", async () => {
  uploadPetImageToFirebase.mockResolvedValue("https://img/s.jpg");
  open();
  await waitFor(() => expect(input("Latitude")).toHaveValue("18.5"));
  fireEvent.change(input("Seen at"), { target: { value: "2026-12-01T09:30" } });
  fireEvent.change(input("Confidence"), { target: { value: "medium" } });
  fireEvent.change(input("Address / landmark"), { target: { value: "  Park gate  " } });
  fireEvent.change(input("Notes"), { target: { value: " Cream collar " } });
  const photo = new File(["x"], "s.jpg");
  fireEvent.change(fileInputs()[1], { target: { files: [photo] } });
  expect(screen.getByAltText("Sighting preview")).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText(/Allow my phone number/));
  fireEvent.click(screen.getByLabelText(/Allow my email/));
  submit();
  await waitFor(() => expect(currentLocation()).toBe("/lost-found/l1"));
  expect(uploadPetImageToFirebase).toHaveBeenCalledWith({ file: photo, currentUser: ME });
  expect(createSighting).toHaveBeenCalledWith("l1", {
    location: { lat: 18.5, long: 73.8, address: "Park gate" },
    seenAt: new Date("2026-12-01T09:30").toISOString(),
    notes: "Cream collar",
    photoUrl: "https://img/s.jpg",
    confidence: "medium",
    canHelp: true,
    phoneContactAllowed: true,
    emailContactAllowed: true,
    contactDetails: "+919876543210\nme@x.com",
  });
  expect(toast.success).toHaveBeenCalledWith("Sighting submitted.");
});

it("opting out of helping clears the sharing choices; no photo → no upload", async () => {
  open();
  await waitFor(() => expect(input("Latitude")).toHaveValue("18.5"));
  fireEvent.change(input("Address / landmark"), { target: { value: "Park" } });
  fireEvent.click(screen.getByLabelText(/Allow my phone number/));
  fireEvent.click(screen.getByLabelText(/I can help if needed/));
  expect(screen.queryByLabelText(/Allow my phone number/)).toBeNull();
  submit();
  await waitFor(() => expect(createSighting).toHaveBeenCalled());
  expect(createSighting.mock.calls[0][1]).toMatchObject({ canHelp: false, phoneContactAllowed: false, emailContactAllowed: false, photoUrl: "" });
  expect(createSighting.mock.calls[0][1]).not.toHaveProperty("contactDetails");
  expect(uploadPetImageToFirebase).not.toHaveBeenCalled();
});

it("sharing needs a phone / email on the account", async () => {
  useAuth.mockReturnValue({ currentUser: { uid: "u1" } });
  open();
  expect(await screen.findByText("Add a phone number to your MILO profile to enable this.")).toBeInTheDocument();
  expect(screen.getByLabelText(/Allow my phone number/)).toBeDisabled();
  expect(screen.getByLabelText(/Allow my email/)).toBeDisabled();
});

it("photo can be removed before submitting", async () => {
  open();
  fireEvent.change(fileInputs()[0], { target: { files: [new File(["a"], "a.jpg")] } });
  fireEvent.change(fileInputs()[0], { target: { files: [new File(["b"], "b.jpg")] } });
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview");
  fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
  expect(screen.queryByAltText("Sighting preview")).toBeNull();
});

it("a report reunited meanwhile stops the submit; API errors are shown", async () => {
  open();
  await waitFor(() => expect(input("Latitude")).toHaveValue("18.5"));
  fireEvent.change(input("Address / landmark"), { target: { value: "Park" } });
  createSighting.mockRejectedValueOnce(Object.assign(new Error("x"), { response: { data: { message: "Report not found" } } }));
  submit();
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Report not found"));
  fetchLostAndFoundById.mockResolvedValue({ uid: "l1", status: "REUNITED" });
  submit();
  await waitFor(() => expect(currentLocation()).toBe("/lost-found/l1"));
  expect(createSighting).toHaveBeenCalledTimes(1);
});

it("back to the report", () => {
  open();
  fireEvent.click(screen.getByRole("button", { name: "← Back to report" }));
  expect(currentLocation()).toBe("/lost-found/l1");
});
