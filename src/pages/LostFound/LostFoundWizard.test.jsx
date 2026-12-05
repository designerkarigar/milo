import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { LostFoundWizardPage } from "./LostFoundWizard";
import { useAuth } from "../../contexts/AuthContext";
import { createLostAndFound } from "../../utils/Functions/LostFound/lostAndFoundApi";
import { fileToBase64Data } from "../../utils/Functions/LostFound/lostFoundUtils";
import { uploadPetImageToFirebase } from "../../utils/Functions/Pets/uploadPetImageToFirebase";
import { detectPetFromImage } from "../../utils/Functions/Pets/detectPetFromImage";
import { reverseGeocodeFromCoords } from "../../utils/Functions/LostFound/reverseGeocode";
import { toast } from "react-toastify";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";
import { fileInputs } from "../../testSupport/dom";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("../../components/PetLookupDatalists", () => ({ PetLookupDatalists: () => null, PET_BREED_LIST_ID: "breeds" }));
jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("../../utils/Functions/Others/resolveS3Url", () => ({ resolveS3UrlForDisplay: (u) => u, parseAwsS3HttpUrlToObjectKey: () => "" }));
jest.mock("../../utils/Functions/LostFound/lostAndFoundApi", () => ({ createLostAndFound: jest.fn() }));
jest.mock("../../utils/Functions/LostFound/lostFoundUtils", () => ({ ...jest.requireActual("../../utils/Functions/LostFound/lostFoundUtils"), fileToBase64Data: jest.fn() }));
jest.mock("../../utils/Functions/Pets/uploadPetImageToFirebase", () => ({ uploadPetImageToFirebase: jest.fn() }));
jest.mock("../../utils/Functions/Pets/detectPetFromImage", () => ({ detectPetFromImage: jest.fn() }));
jest.mock("../../utils/Functions/LostFound/reverseGeocode", () => ({ reverseGeocodeFromCoords: jest.fn() }));

const PHOTO = new File(["img"], "bruno.png", { type: "image/png" });
const open = (mode) => renderRoute(<LostFoundWizardPage />, { url: `/lost-found/report${mode ? `?mode=${mode}` : ""}`, path: "/lost-found/report" });
const pickPhoto = (file = PHOTO) => fireEvent.change(fileInputs()[1], { target: { files: [file] } });
const next = () => fireEvent.click(screen.getByRole("button", { name: "Looks good — next!" }));
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Prefix match: a label can also hold an "AI" chip or its validation message.
const field = (label) => screen.getByLabelText(new RegExp(`^${escapeRegExp(label)}`));

beforeEach(() => {
  useAuth.mockReturnValue({ currentUser: { uid: "u1", email: "me@x.com" } });
  localStorage.clear();
  localStorage.setItem("username", "me");
  URL.createObjectURL = jest.fn(() => "blob:preview");
  uploadPetImageToFirebase.mockResolvedValue("https://img/bruno.png");
  fileToBase64Data.mockResolvedValue("BASE64");
  createLostAndFound.mockResolvedValue({});
  detectPetFromImage.mockReturnValue(new Promise(() => {}));
  delete navigator.geolocation;
});

it("guests are sent to sign in", () => {
  useAuth.mockReturnValue({ currentUser: null });
  open("lost");
  expect(currentLocation()).toMatch(/^\/home\?signin=1/);
});

describe("step 1: photo and kind", () => {
  it("needs a photo, then a kind", async () => {
    open();
    next();
    expect(toast.warning).toHaveBeenCalledWith("Snap or upload a photo first.");
    pickPhoto();
    expect(screen.getByAltText("Pet preview")).toHaveAttribute("src", "blob:preview");
    next();
    expect(toast.warning).toHaveBeenCalledWith("Pick Lost or Found above.");
    expect(uploadPetImageToFirebase).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "😿 I lost a pet" }));
    next();
    expect(await screen.findByRole("heading", { name: "Pin the scene (only if you want)" })).toBeInTheDocument();
    // A lost report sends its photo with the report itself — no early upload (that copy was never used).
    expect(uploadPetImageToFirebase).not.toHaveBeenCalled();
    expect(detectPetFromImage).not.toHaveBeenCalled(); // AI only for found pets
  });

  it("a found pet's photo is uploaded first so MILO can identify it", async () => {
    open("found");
    pickPhoto();
    next();
    await waitFor(() => expect(uploadPetImageToFirebase).toHaveBeenCalledWith({ file: PHOTO, currentUser: { uid: "u1", email: "me@x.com" } }));
    expect(detectPetFromImage).toHaveBeenCalledWith("https://img/bruno.png");
  });

  it("upload failure stays on step 1 with the reason", async () => {
    uploadPetImageToFirebase.mockRejectedValue(new Error("Quota exceeded"));
    open("found");
    pickPhoto();
    next();
    expect(await screen.findByText("Quota exceeded")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("Couldn’t upload photo.");
  });

  it("camera button opens the picker; empty pick is ignored; exit goes back", () => {
    open("found");
    const click = jest.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    fireEvent.click(screen.getByRole("button", { name: "Take photo" }));
    fireEvent.click(screen.getByRole("button", { name: "Choose from gallery" }));
    expect(click).toHaveBeenCalledTimes(2);
    click.mockRestore();
    fireEvent.change(fileInputs()[0], { target: { files: [] } });
    expect(screen.queryByAltText("Pet preview")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Exit" }));
    expect(currentLocation()).toBe("/lost-found");
  });
});

describe("found pet: AI fills the details in the background", () => {
  it("applies detection results and marks AI fields", async () => {
    detectPetFromImage.mockResolvedValue({ petType: "cat", breed: "Persian", mostSimilarTraits: ["White"], recommendedFood: "Fish", ageCategory: "Adult", confidence: 0.9 });
    open("found");
    pickPhoto();
    next();
    await screen.findByRole("heading", { name: "Pin the scene (only if you want)" });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("MILO found clues — peek at pet details!", expect.any(Object)));
    expect(detectPetFromImage).toHaveBeenCalledWith("https://img/bruno.png");
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(field("Pet type *")).toHaveValue("CAT");
    expect(field("Breed")).toHaveValue("Persian");
    expect(field("Color / markings")).toHaveValue("White");
    expect(field("Description *").value).toMatch(/Diet suggestion \(AI\): Fish/);
    expect(screen.getAllByText("AI")).toHaveLength(4);
    expect(screen.getByText("MILO peeked at your pic")).toBeInTheDocument();
    expect(screen.getByText("90%")).toBeInTheDocument();
    expect(screen.getByText("Age vibe:")).toBeInTheDocument();
  });

  it("shows progress while identifying and a gentle message when it fails", async () => {
    let fail;
    detectPetFromImage.mockReturnValue(new Promise((_, reject) => (fail = reject)));
    open("found");
    pickPhoto();
    next();
    expect(await screen.findByRole("status")).toHaveTextContent("MILO is identifying the pet");
    fireEvent.click(screen.getByRole("button", { name: "Skip for now" }));
    expect(screen.getByText(/still chewing on your photo/)).toBeInTheDocument();
    fail(Object.assign(new Error("x"), { response: { data: { message: "Vision is down" } } }));
    expect(await screen.findByText("Vision is down")).toBeInTheDocument();
  });
});

describe("step 2: location", () => {
  const toStep2 = async () => {
    open("lost");
    pickPhoto();
    next();
    await screen.findByRole("heading", { name: "Pin the scene (only if you want)" });
  };

  it("GPS fills the address from reverse geocoding", async () => {
    navigator.geolocation = { getCurrentPosition: (ok) => ok({ coords: { latitude: 18.5, longitude: 73.8 } }) };
    reverseGeocodeFromCoords.mockResolvedValue({ address: "MG Road", city: "Pune", state: "MH", zip: "", country: "India" });
    await toStep2();
    expect(screen.queryByText("Lat/long locked · tweak text fields freely")).toBeNull(); // no fix yet
    fireEvent.click(screen.getByRole("button", { name: "📡 Drop a pin (GPS)" }));
    await waitFor(() => expect(field("City")).toHaveValue("Pune"));
    expect(field("Street / landmark")).toHaveValue("MG Road");
    expect(screen.getByText("Lat/long locked · tweak text fields freely")).toBeInTheDocument();
    expect(toast.info).toHaveBeenCalledWith("Add PIN/ZIP if it’s blank.", expect.any(Object));
  });

  it("GPS without an address keeps the coordinates; blocked GPS warns", async () => {
    let allow = true;
    navigator.geolocation = { getCurrentPosition: (ok, deny) => (allow ? ok({ coords: { latitude: 1, longitude: 2 } }) : deny()) };
    reverseGeocodeFromCoords.mockRejectedValue(new Error("offline"));
    await toStep2();
    fireEvent.click(screen.getByRole("button", { name: "📡 Drop a pin (GPS)" }));
    await waitFor(() => expect(toast.warning).toHaveBeenCalledWith("Got coordinates — street fields are yours to finish."));
    allow = false;
    fireEvent.click(screen.getByRole("button", { name: "📡 Drop a pin (GPS)" }));
    expect(await screen.findByText("GPS blocked — type an area or tap Skip.")).toBeInTheDocument();
  });

  it("no GPS in this browser", async () => {
    await toStep2();
    fireEvent.click(screen.getByRole("button", { name: "📡 Drop a pin (GPS)" }));
    expect(toast.error).toHaveBeenCalledWith("GPS isn’t available here.");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("heading", { name: "Upload or capture that furry face" })).toBeInTheDocument();
  });
});

describe("steps 3–5: details, contact and submit", () => {
  const toStep3 = async (mode = "lost", { gps = false } = {}) => {
    open(mode);
    pickPhoto();
    next();
    await screen.findByRole("heading", { name: "Pin the scene (only if you want)" });
    if (gps) {
      fireEvent.click(screen.getByRole("button", { name: "📡 Drop a pin (GPS)" }));
      await screen.findByText("Lat/long locked · tweak text fields freely");
    }
    fireEvent.change(field("City"), { target: { value: " Pune " } });
    fireEvent.change(field("State"), { target: { value: "MH" } });
    fireEvent.change(field("ZIP"), { target: { value: "411001" } });
    fireEvent.change(field("Country"), { target: { value: "" } });
    fireEvent.change(field("Street / landmark"), { target: { value: "Park" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  };

  it("details need a description", async () => {
    await toStep3();
    fireEvent.click(screen.getByRole("button", { name: "Nicely done — almost done!" }));
    expect(screen.getByText("Description is required.")).toBeInTheDocument();
    expect(toast.warning).toHaveBeenCalledWith("Pet type and description are needed.");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("heading", { name: "Pin the scene (only if you want)" })).toBeInTheDocument();
  });

  it("submits a full lost report with phone contact allowed", async () => {
    await toStep3();
    fireEvent.change(field("Pet type *"), { target: { value: "CAT" } });
    fireEvent.change(field("Breed"), { target: { value: "Persian" } });
    fireEvent.change(field("Name"), { target: { value: "Kitty" } });
    fireEvent.change(field("Gender"), { target: { value: "female" } });
    fireEvent.change(field("Color / markings"), { target: { value: "White" } });
    fireEvent.change(field("Description *"), { target: { value: "Pink collar" } });
    fireEvent.click(screen.getByRole("button", { name: "Nicely done — almost done!" }));
    expect(screen.getByRole("heading", { name: "How can others reach you?" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Launch report 🚀" }));
    expect(screen.getByText("How can someone reach you?")).toBeInTheDocument();
    expect(createLostAndFound).not.toHaveBeenCalled();

    fireEvent.change(field("Contact (phone or email) *"), { target: { value: " +91 98765 43210 " } });
    fireEvent.click(screen.getByRole("button", { name: "Launch report 🚀" }));
    expect(await screen.findByRole("heading", { name: "Thank you from MILO" })).toBeInTheDocument();
    expect(fileToBase64Data).toHaveBeenCalledWith(PHOTO);
    expect(createLostAndFound).toHaveBeenCalledWith({
      userName: "me", status: "LOST", petType: "CAT", breed: "Persian", name: "Kitty", gender: "female", color: "White", description: "Pink collar",
      photos: [{ base64Data: "BASE64", type: "IMAGE", contentType: "image/png", name: "bruno.png" }],
      // typed address, no GPS fix → no coordinates (never a pin at 0,0)
      location: { city: "Pune", zip: "411001", country: "India", state: "MH", address: "Park" },
      contactDetails: "+91 98765 43210", phoneContactAllowed: true,
    });
    fireEvent.click(screen.getByRole("button", { name: "Back to Lost & Found" }));
    expect(currentLocation()).toBe("/lost-found");
  });

  it("a GPS fix is saved with the report", async () => {
    navigator.geolocation = { getCurrentPosition: (ok) => ok({ coords: { latitude: 18.5, longitude: 73.8 } }) };
    reverseGeocodeFromCoords.mockResolvedValue({ city: "Pune", zip: "411001" });
    await toStep3("lost", { gps: true });
    fireEvent.change(field("Description *"), { target: { value: "Pink collar" } });
    fireEvent.click(screen.getByRole("button", { name: "Nicely done — almost done!" }));
    fireEvent.change(field("Contact (phone or email) *"), { target: { value: "me@x.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Launch report 🚀" }));
    await screen.findByRole("heading", { name: "Thank you from MILO" });
    expect(createLostAndFound.mock.calls[0][0].location).toMatchObject({ lat: 18.5, long: 73.8 });
  });

  it("email contact; unnamed pets are 'Unknown'; failures keep the form", async () => {
    createLostAndFound.mockRejectedValueOnce(Object.assign(new Error("x"), { response: { data: { message: "Too many reports" } } }));
    await toStep3("found");
    fireEvent.change(field("Description *"), { target: { value: "Friendly" } });
    fireEvent.click(screen.getByRole("button", { name: "Nicely done — almost done!" }));
    fireEvent.change(field("Contact (phone or email) *"), { target: { value: "me@x.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Launch report 🚀" }));
    expect(await screen.findByText("Too many reports")).toBeInTheDocument();
    expect(createLostAndFound.mock.calls[0][0]).toMatchObject({ status: "FOUND", name: "Unknown", emailContactAllowed: true });
    expect(createLostAndFound.mock.calls[0][0]).not.toHaveProperty("phoneContactAllowed");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("heading", { name: "Pet details — your rules" })).toBeInTheDocument();
  });

  it("unreadable photo stops the submit", async () => {
    fileToBase64Data.mockResolvedValue("");
    await toStep3();
    fireEvent.change(field("Description *"), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: "Nicely done — almost done!" }));
    fireEvent.change(field("Contact (phone or email) *"), { target: { value: "me@x.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Launch report 🚀" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn’t read the photo file."));
    expect(createLostAndFound).not.toHaveBeenCalled();
  });

  it("without a stored or Firebase name the member is asked to sign in again", async () => {
    localStorage.removeItem("username");
    useAuth.mockReturnValue({ currentUser: { uid: "u1" } });
    await toStep3();
    fireEvent.change(field("Description *"), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: "Nicely done — almost done!" }));
    fireEvent.click(screen.getByRole("button", { name: "Launch report 🚀" }));
    expect(toast.error).toHaveBeenCalledWith("Sign in to submit.");
    expect(currentLocation()).toBe("/home");
  });
});
