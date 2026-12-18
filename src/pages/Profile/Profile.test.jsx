import React from "react";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Profile } from "./Profile";
import { useAuth } from "../../contexts/AuthContext";
import { loggedInUser } from "../../utils/Functions/Users/loggedInUser";
import { updateMyProfile, updateMyProfilePhoto } from "../../utils/Functions/Users/profileApi";
import { imageFileToJpegBase64 } from "../../utils/Functions/Others/imageFile";
import { deleteMyAccount } from "../../utils/Functions/Users/accountApi";
import { toast } from "react-toastify";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";
import { fileInputs } from "../../testSupport/dom";
import { StaticMediaBaseUrl } from "../../utils/Constants/Url";

const cdnBase = StaticMediaBaseUrl.endsWith("/") ? StaticMediaBaseUrl : `${StaticMediaBaseUrl}/`;

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), success: jest.fn() } }));
jest.mock("./AddressesSection", () => ({ AddressesSection: () => <section aria-label="Saved addresses" /> }));
jest.mock("./LocationFields", () => ({
  LocationFields: ({ value, onChange }) => <input aria-label="City" value={value.city} onChange={(e) => onChange({ ...value, city: e.target.value })} />,
}));
jest.mock("../../utils/Functions/Users/loggedInUser", () => ({ loggedInUser: jest.fn() }));
jest.mock("../../utils/Functions/Users/profileApi", () => ({ updateMyProfile: jest.fn(), updateMyProfilePhoto: jest.fn() }));
jest.mock("../../utils/Functions/Others/imageFile", () => ({ ...jest.requireActual("../../utils/Functions/Others/imageFile"), imageFileToJpegBase64: jest.fn() }));
// accountApi imports Firebase auth (not loadable under jsdom), so mock it whole; the word matches the real constant.
jest.mock("../../utils/Functions/Users/accountApi", () => ({ DELETE_CONFIRMATION_WORD: "DELETE", deleteMyAccount: jest.fn() }));
jest.mock("../../utils/Functions/Api/apiClient", () => require("../../testSupport/apiResponses").mockApiClientModule());

const me = { userName: "asha@x.org", email: "asha@x.org", firstName: "Asha", lastName: "R", mobile: "+91 98765 43210", about: "Dog mom", location: { city: "Pune", state: "MH", extra: "ignored" }, photos: [{ url: "https://img/old.jpg" }] };
const open = () => renderRoute(<Profile />, { url: "/profile" });
// Labels include the field's error message once shown, so match them by prefix.
const field = (label) => screen.getByLabelText(label);
const jpeg = () => new File(["x"], "me.jpg", { type: "image/jpeg" });
const signOut = jest.fn();

beforeEach(() => {
  useAuth.mockReturnValue({ currentUser: { uid: "u1" }, signOut });
  signOut.mockResolvedValue();
  loggedInUser.mockResolvedValue(me);
});

it("guests are sent to sign in", () => {
  useAuth.mockReturnValue({ currentUser: null, signOut });
  open();
  expect(currentLocation()).toMatch(/^\/home\?signin=1/);
});

it("shows my details, photo and sections", async () => {
  open();
  expect(await screen.findByRole("heading", { name: "Asha R" })).toBeInTheDocument();
  expect(screen.getByText("asha@x.org")).toBeInTheDocument();
  expect(field(/First name/)).toHaveValue("Asha");
  expect(field(/^Phone/)).toHaveValue("+91 98765 43210");
  expect(field(/^About you/)).toHaveValue("Dog mom");
  expect(field("City")).toHaveValue("Pune");
  expect(screen.getByRole("img")).toHaveAttribute("src", "https://img/old.jpg");
  expect(screen.getByRole("button", { name: "Change photo" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Save profile" })).toBeDisabled(); // nothing changed yet
  expect(screen.getByRole("region", { name: "Saved addresses" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Delete account" })).toBeInTheDocument();
});

it("a raw (private) S3 URL in profilePhoto/photos is rewritten to the CDN, not rendered as-is", async () => {
  loggedInUser.mockResolvedValue({
    ...me,
    profilePhoto: "https://s3.ap-south-1.amazonaws.com/milo-s3-bucket-25/u1/cover.jpg",
  });
  open();
  await screen.findByRole("heading", { name: "Asha R" });
  const src = screen.getByRole("img").getAttribute("src");
  expect(src).not.toContain("s3.ap-south-1.amazonaws.com");
  expect(src).toBe(`${cdnBase}u1/cover.jpg`);
});

it("a profile with no name or photo shows initials from the user name", async () => {
  loggedInUser.mockResolvedValue({ userName: "zed@x.org" });
  open();
  expect(await screen.findByRole("heading", { name: "zed@x.org" })).toBeInTheDocument();
  expect(screen.getByText("Z")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Add photo" })).toBeInTheDocument();
  cleanup();
  loggedInUser.mockResolvedValue({});
  open();
  expect(await screen.findByText("U")).toBeInTheDocument();
});

it("validates, saves and reloads the profile", async () => {
  updateMyProfile.mockResolvedValue({});
  loggedInUser.mockResolvedValueOnce(me).mockResolvedValueOnce({ ...me, firstName: "Asha K", mobile: "" });
  open();
  await screen.findByRole("heading", { name: "Asha R" });
  fireEvent.change(field(/First name/), { target: { value: " " } });
  fireEvent.change(field(/^Phone/), { target: { value: "call me" } });
  fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
  expect(screen.getByText("First name is required.")).toBeInTheDocument();
  expect(screen.getByText("Enter a valid phone number.")).toBeInTheDocument();
  expect(field(/First name/)).toHaveAttribute("aria-invalid", "true");
  expect(updateMyProfile).not.toHaveBeenCalled();

  fireEvent.change(field(/First name/), { target: { value: "Asha K" } });
  fireEvent.change(field(/^Phone/), { target: { value: "" } });
  fireEvent.change(field("City"), { target: { value: "Mumbai" } });
  fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
  expect(await screen.findByRole("heading", { name: "Asha K R" })).toBeInTheDocument();
  expect(updateMyProfile).toHaveBeenCalledWith(expect.objectContaining({ firstName: "Asha K", mobile: "", location: expect.objectContaining({ city: "Mumbai", state: "MH" }) }));
  expect(updateMyProfile.mock.calls[0][0].location).not.toHaveProperty("extra");
  expect(toast.success).toHaveBeenCalledWith("Profile saved.");
});

it("if the reload after saving fails, my edits are kept as the saved state", async () => {
  updateMyProfile.mockResolvedValue({});
  loggedInUser.mockResolvedValueOnce(me).mockRejectedValueOnce(new Error("down"));
  open();
  await screen.findByRole("heading", { name: "Asha R" });
  fireEvent.change(field(/^About you/), { target: { value: "Cat dad too" } });
  fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Profile saved."));
  expect(field(/^About you/)).toHaveValue("Cat dad too");
  expect(screen.getByRole("button", { name: "Save profile" })).toBeDisabled();
});

it("a failed save is reported; discard restores the saved values", async () => {
  updateMyProfile.mockRejectedValue(new Error("Phone already in use"));
  open();
  await screen.findByRole("heading", { name: "Asha R" });
  fireEvent.change(field(/^Phone/), { target: { value: "+91 11111 22222" } });
  fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Phone already in use"));
  fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));
  expect(field(/^Phone/)).toHaveValue("+91 98765 43210");
  expect(screen.queryByRole("button", { name: "Discard changes" })).toBeNull();
});

it("load failure", async () => {
  loggedInUser.mockRejectedValue(new Error("down"));
  open();
  expect(await screen.findByText("We couldn't load your profile. Please refresh the page.")).toBeInTheDocument();
});

describe("profile photo", () => {
  it("uploads a new photo and previews it immediately", async () => {
    imageFileToJpegBase64.mockResolvedValue({ base64: "QUJD", contentType: "image/jpeg" });
    updateMyProfilePhoto.mockResolvedValue({});
    loggedInUser.mockResolvedValueOnce(me).mockResolvedValueOnce({ ...me, profilePhoto: "https://img/cached.jpg" });
    open();
    await screen.findByRole("heading", { name: "Asha R" });
    fireEvent.change(fileInputs()[0], { target: { files: [jpeg()] } });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Profile photo updated."));
    expect(imageFileToJpegBase64).toHaveBeenCalledWith(expect.any(File), { maxSide: 512 });
    expect(updateMyProfilePhoto).toHaveBeenCalledWith(me.photos, "QUJD", "image/jpeg");
    expect(screen.getByRole("img")).toHaveAttribute("src", "data:image/jpeg;base64,QUJD");
  });

  it("the button opens the file picker", async () => {
    open();
    await screen.findByRole("heading", { name: "Asha R" });
    const click = jest.spyOn(fileInputs()[0], "click").mockImplementation(() => {});
    fireEvent.click(screen.getByRole("button", { name: "Change photo" }));
    expect(click).toHaveBeenCalled();
  });

  it("rejects unsupported files and reports upload failures", async () => {
    imageFileToJpegBase64.mockRejectedValue(new Error("That file couldn't be read as an image."));
    open();
    await screen.findByRole("heading", { name: "Asha R" });
    fireEvent.change(fileInputs()[0], { target: { files: [new File(["x"], "a.gif", { type: "image/gif" })] } });
    expect(toast.error).toHaveBeenCalledWith("Use a JPG, PNG or WebP image.");
    fireEvent.change(fileInputs()[0], { target: { files: [] } });
    expect(imageFileToJpegBase64).not.toHaveBeenCalled();
    fireEvent.change(fileInputs()[0], { target: { files: [jpeg()] } });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("That file couldn't be read as an image."));
    expect(screen.getByRole("button", { name: "Change photo" })).toBeEnabled();
  });

  it("keeps the old record if the reload after uploading fails", async () => {
    imageFileToJpegBase64.mockResolvedValue({ base64: "QUJD", contentType: "image/jpeg" });
    updateMyProfilePhoto.mockResolvedValue({});
    loggedInUser.mockResolvedValueOnce(me).mockRejectedValueOnce(new Error("down"));
    open();
    await screen.findByRole("heading", { name: "Asha R" });
    fireEvent.change(fileInputs()[0], { target: { files: [jpeg()] } });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Profile photo updated."));
    expect(screen.getByRole("heading", { name: "Asha R" })).toBeInTheDocument();
  });
});

describe("delete account", () => {
  const realLocation = window.location;
  beforeEach(() => {
    delete window.location;
    window.location = { ...realLocation, assign: jest.fn() };
  });
  afterEach(() => {
    window.location = realLocation;
  });

  const startDelete = async () => {
    open();
    await screen.findByRole("heading", { name: "Asha R" });
    fireEvent.click(screen.getByRole("button", { name: "Delete my account…" }));
  };

  it("requires typing DELETE, then deletes, signs out and goes home", async () => {
    deleteMyAccount.mockResolvedValue({ loginDeleted: true });
    await startDelete();
    const confirm = screen.getByRole("button", { name: "Permanently delete my account" });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Type DELETE to confirm"), { target: { value: "delete" } });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Type DELETE to confirm"), { target: { value: " DELETE " } });
    fireEvent.click(confirm);
    await waitFor(() => expect(window.location.assign).toHaveBeenCalledWith("/home"));
    expect(signOut).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith("Your account and data have been deleted.");
  });

  it("when only the Milo data could be deleted it says so; a failed sign-out doesn't block", async () => {
    deleteMyAccount.mockResolvedValue({ loginDeleted: false });
    signOut.mockRejectedValue(new Error("offline"));
    await startDelete();
    fireEvent.change(screen.getByLabelText("Type DELETE to confirm"), { target: { value: "DELETE" } });
    fireEvent.click(screen.getByRole("button", { name: "Permanently delete my account" }));
    await waitFor(() => expect(window.location.assign).toHaveBeenCalledWith("/home"));
    expect(toast.success).toHaveBeenCalledWith("Your Milo data has been deleted. You've been signed out.");
  });

  it("a failed delete is reported and can be retried; cancel resets", async () => {
    deleteMyAccount.mockRejectedValue(new Error("Try again later"));
    await startDelete();
    fireEvent.change(screen.getByLabelText("Type DELETE to confirm"), { target: { value: "DELETE" } });
    fireEvent.click(screen.getByRole("button", { name: "Permanently delete my account" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Try again later"));
    expect(screen.getByRole("button", { name: "Permanently delete my account" })).toBeEnabled();
    expect(window.location.assign).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete my account…" }));
    expect(screen.getByLabelText("Type DELETE to confirm")).toHaveValue("");
  });
});
