import React from "react";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { toast } from "react-toastify";
import ManageUser from "./ManageUser";
import { StaticMediaBaseUrl } from "../../utils/Constants/Url";

const cdnBase = StaticMediaBaseUrl.endsWith("/") ? StaticMediaBaseUrl : `${StaticMediaBaseUrl}/`;
import { getUserInfo } from "../../utils/Functions/Users/getUserInfo";
import { updateUserVerification } from "../../utils/Functions/Users/updateUserVerification";
import { setUserSuspended } from "../../utils/Functions/Admin/userSuspensionApi";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";
import { containerOf } from "../../testSupport/dom";

jest.mock("react-toastify", () => require("./PetServices/testing/mocks").toastMock());
jest.mock("../../utils/Functions/Api/apiClient", () => require("./PetServices/testing/mocks").apiClientMock());
jest.mock("../../utils/Functions/Users/getUserInfo", () => ({ getUserInfo: jest.fn() }));
jest.mock("../../utils/Functions/Users/updateUserVerification", () => ({ updateUserVerification: jest.fn() }));
// The activity table has its own tests; here it shows which view the card asked for.
jest.mock("../components/Activity/ActivityTable", () => (props) => <output aria-label={`Activity: ${props.label}`}>{JSON.stringify({ filters: props.filters, kind: props.kind })}</output>);
jest.mock("../../utils/Functions/Admin/userSuspensionApi", () => ({
  ...jest.requireActual("../../utils/Functions/Admin/userSuspensionApi"),
  setUserSuspended: jest.fn(),
}));

const USER = {
  userName: "asha@x.org",
  idpUserName: "cognito-asha",
  firstName: "Asha",
  lastName: "Rao",
  email: "asha@x.org",
  mobile: "+919800000000",
  about: "Dog mum",
  customRole: "VET_OWNER",
  verified: false,
  profilePhoto: { url: "https://cdn/asha.jpg" },
  location: { address: "1 MG Road", city: "Pune", state: "MH", pin_code: "411001", country: "India", lat: 18.5, long: 73.8 },
  timezone: "Asia/Kolkata",
  pets: ["p1", "p2"],
  vets: ["v1"],
  creches: ["c1"],
  ngo: ["n1"],
  activists: ["a1"],
  services: ["s1"],
  devices: [{ type: "phone", model: "Pixel", os: "Android 15", deviceId: "d1", addedAt: 1700000000000 }],
  photos: [{ url: "https://cdn/id.jpg", isIdProof: true }, { url: "https://cdn/2.jpg" }],
  crdt: 1700000000000,
  lastAIOperationExecutedAt: 1700000000000,
  profileCompletionMask: 7,
};

const open = (username = "asha@x.org") =>
  renderRoute(<ManageUser />, { url: username === null ? "/dashboard/manage_user" : `/dashboard/manage_user?username=${encodeURIComponent(username)}`, path: "/dashboard/manage_user", history: ["/dashboard/all-user"] });
const loaded = () => screen.findByRole("heading", { name: "Asha Rao" });
/** "Label: value" lines are <strong>Label:</strong> value inside one block. */
const info = (label) => containerOf(screen.getByText(label), "div").textContent;
const click = (name) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => getUserInfo.mockResolvedValue(USER));

it("shows the user's profile, location, associations, devices and photos", async () => {
  open();
  await loaded();
  expect(getUserInfo).toHaveBeenCalledWith("asha@x.org");
  expect(info("Mobile:")).toBe("Mobile: +919800000000");
  expect(info("IDP Username:")).toBe("IDP Username: cognito-asha");
  expect(screen.getByText("Dog mum")).toBeInTheDocument();
  expect(screen.getByText("VET_OWNER")).toBeInTheDocument();
  expect(info("Zip Code:")).toBe("Zip Code: 411001");
  expect(info("Longitude:")).toBe("Longitude: 73.8");
  expect(info("Timezone:")).toBe("Timezone: Asia/Kolkata");
  expect(screen.getByText("Pets (2):")).toBeInTheDocument();
  expect(screen.getByText("NGO (1):")).toBeInTheDocument();
  expect(screen.getByText("Devices (1)")).toBeInTheDocument();
  expect(info("Resolution:")).toBe("Resolution: N/A");
  expect(info("Last Active:")).toBe("Last Active: N/A");
  expect(screen.getByText("ID Proof")).toBeInTheDocument();
  expect(info("Updated At:")).toBe("Updated At: N/A");
  expect(info("Profile Completion Mask:")).toBe("Profile Completion Mask: 7");
  expect(screen.getByRole("button", { name: "✗ Not Verified" })).toBeInTheDocument();
});

it("a sparse record falls back to N/A and hides empty sections", async () => {
  getUserInfo.mockResolvedValue({ userName: "bare", profilePhoto: "https://cdn/legacy.jpg", verified: true });
  open("bare");
  expect(await screen.findByRole("heading", { name: "N/A" })).toBeInTheDocument();
  expect(screen.getByRole("img", { name: "Profile" })).toHaveAttribute("src", "https://cdn/legacy.jpg");
  expect(screen.getByText("Location information not available")).toBeInTheDocument();
  expect(screen.queryByText(/^Devices/)).toBeNull();
  expect(screen.queryByText("Photos Gallery")).toBeNull();
  expect(screen.getByRole("button", { name: "✓ Verified" })).toBeInTheDocument();
});

it("a raw (private) S3 URL in profilePhoto/photos is rewritten to the CDN, not rendered as-is", async () => {
  getUserInfo.mockResolvedValue({
    userName: "asha",
    profilePhoto: "https://s3.ap-south-1.amazonaws.com/milo-s3-bucket-25/u1/profile.jpg",
    photos: [{ url: "https://s3.ap-south-1.amazonaws.com/milo-s3-bucket-25/u1/gallery1.jpg" }],
  });
  open("asha");
  const profileSrc = await screen.findByRole("img", { name: "Profile" }).then((img) => img.getAttribute("src"));
  expect(profileSrc).not.toContain("s3.ap-south-1.amazonaws.com");
  expect(profileSrc).toBe(`${cdnBase}u1/profile.jpg`);
  const gallerySrc = screen.getByRole("img", { name: "Gallery item 1" }).getAttribute("src");
  expect(gallerySrc).not.toContain("s3.ap-south-1.amazonaws.com");
  expect(gallerySrc).toBe(`${cdnBase}u1/gallery1.jpg`);
});

it("explains when no user is selected or the user doesn't exist, with a way back", async () => {
  open(null);
  expect(await screen.findByRole("alert")).toHaveTextContent("No user selected.");
  expect(getUserInfo).not.toHaveBeenCalled();
  click("← Back");
  expect(currentLocation()).toBe("/dashboard/all-user");
});

it("a missing user is reported by name; other load errors by message", async () => {
  getUserInfo.mockResolvedValue(null);
  open("ghost");
  expect(await screen.findByRole("alert")).toHaveTextContent('No user found with userName "ghost".');
});

it("load failures without a message get a generic one", async () => {
  getUserInfo.mockRejectedValue({});
  open();
  expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't load this user.");
});

it("toggles verification and refreshes the record in place", async () => {
  updateUserVerification.mockResolvedValue();
  getUserInfo.mockResolvedValueOnce(USER).mockResolvedValueOnce({ ...USER, verified: true });
  open();
  await loaded();
  click("✗ Not Verified");
  expect(await screen.findByRole("button", { name: "✓ Verified" })).toBeInTheDocument();
  expect(updateUserVerification).toHaveBeenCalledWith("user", "asha@x.org", true);
  expect(toast.success).toHaveBeenCalledWith("User verified.");
  getUserInfo.mockRejectedValueOnce(new Error("offline"));
  click("✓ Verified");
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Saved, but we couldn't refresh this user. Reload the page to see the latest."));
  expect(updateUserVerification).toHaveBeenLastCalledWith("user", "asha@x.org", false);
  expect(toast.success).toHaveBeenLastCalledWith("Verification removed.");
  expect(screen.getByRole("heading", { name: "Asha Rao" })).toBeInTheDocument();
});

it("verification failures are reported", async () => {
  updateUserVerification.mockRejectedValueOnce(new Error("Forbidden")).mockRejectedValueOnce({});
  open();
  await loaded();
  click("✗ Not Verified");
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Forbidden"));
  click("✗ Not Verified");
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("We couldn't update verification."));
});

describe("suspending a member", () => {
  const dialog = () => within(screen.getByRole("dialog"));
  const SUSPENDED = { ...USER, suspended: true, suspension: { by: "admin1", at: 1700000000000, reason: "Scam listings" } };

  it("the old Cognito-only account buttons are gone (members sign in with Firebase)", async () => {
    open();
    await loaded();
    for (const name of ["Signout Globally", "Disable", "Enable", "Delete User"]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
  });

  it("asks for a reason, suspends, and refreshes the record in place", async () => {
    setUserSuspended.mockResolvedValue({ userName: "asha@x.org", suspended: true, signInBlocked: true });
    getUserInfo.mockResolvedValueOnce(USER).mockResolvedValueOnce(SUSPENDED);
    open();
    await loaded();
    click("Suspend…");
    expect(dialog().getByRole("heading", { name: "Suspend Asha Rao" })).toBeInTheDocument();
    const confirm = dialog().getByRole("button", { name: "Suspend account" });
    expect(confirm).toBeDisabled();
    fireEvent.change(dialog().getByLabelText("Reason (shown to them)"), { target: { value: "  Scam listings " } });
    fireEvent.click(confirm);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Account suspended and signed out everywhere."));
    expect(setUserSuspended).toHaveBeenCalledWith("asha@x.org", true, "  Scam listings ");
    await screen.findByText("Account suspended");
    const banner = screen.getAllByRole("status").find((el) => el.textContent.startsWith("Account suspended"));
    expect(banner).toHaveTextContent(/^Account suspended on .* by admin1\.Reason: Scam listings$/);
    expect(screen.getByRole("button", { name: "Lift suspension" })).toBeInTheDocument();
  });

  it("warns when Firebase sign-in couldn't be blocked", async () => {
    setUserSuspended.mockResolvedValue({ userName: "asha@x.org", suspended: true, signInBlocked: false });
    open();
    await loaded();
    click("Suspend…");
    fireEvent.change(dialog().getByLabelText("Reason (shown to them)"), { target: { value: "x" } });
    fireEvent.click(dialog().getByRole("button", { name: "Suspend account" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/couldn't be blocked/)));
  });

  it("lifts a suspension after confirming; a refusal is reported and the dialog stays", async () => {
    getUserInfo.mockResolvedValue(SUSPENDED);
    setUserSuspended.mockRejectedValueOnce(new Error("This account isn't suspended.")).mockResolvedValueOnce({ userName: "asha@x.org", suspended: false, signInBlocked: false });
    open();
    await loaded();
    click("Lift suspension");
    fireEvent.click(dialog().getByRole("button", { name: "Lift suspension" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("This account isn't suspended."));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.click(dialog().getByRole("button", { name: "Lift suspension" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Suspension lifted. They can sign in again."));
    expect(setUserSuspended).toHaveBeenLastCalledWith("asha@x.org", false, "");
  });

  it("cancel closes without calling the API", async () => {
    open();
    await loaded();
    click("Suspend…");
    fireEvent.click(dialog().getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(setUserSuspended).not.toHaveBeenCalled();
  });

  it("shows a lifted suspension's history, and offers nothing for admin accounts", async () => {
    getUserInfo.mockResolvedValueOnce({ ...USER, suspended: false, suspension: { reason: "Spam", liftedBy: "admin2", liftedAt: 1700000000000 } });
    const { unmount } = open();
    await loaded();
    expect(screen.getByText(/Suspension lifted on .* by admin2 \(was: Spam\)\./)).toBeInTheDocument();
    unmount();
    getUserInfo.mockResolvedValueOnce({ ...USER, customRole: "admin" });
    open();
    await loaded();
    expect(screen.queryByRole("button", { name: "Suspend…" })).toBeNull();
  });
});

describe("activity", () => {
  const shown = (label) => JSON.parse(screen.getByRole("status", { name: `Activity: ${label}` }).textContent);

  it("shows the last sign-in, or that none is recorded yet", async () => {
    getUserInfo.mockResolvedValueOnce({ ...USER, lastLoginAt: 1700000000000, lastLoginProvider: "google.com", lastLoginPlatform: "web" });
    const { unmount } = open();
    await loaded();
    expect(info("Last sign-in:")).toBe(`Last sign-in: ${new Date(1700000000000).toLocaleString()} · Google · Web`);
    unmount();
    open();
    await loaded();
    expect(info("Last sign-in:")).toBe("Last sign-in: Not recorded yet");
  });

  it("tabs switch between sign-ins, what they did, and what was done to the account", async () => {
    open();
    await loaded();
    const group = within(screen.getByRole("group", { name: "Activity view" }));
    expect(group.getByRole("button", { name: "Sign-ins" })).toHaveAttribute("aria-pressed", "true");
    expect(shown("Sign-ins")).toEqual({ filters: { userName: "asha@x.org" }, kind: "LOGIN" });
    fireEvent.click(group.getByRole("button", { name: "By this user" }));
    expect(shown("By this user")).toEqual({ filters: { userName: "asha@x.org" } });
    fireEvent.click(group.getByRole("button", { name: "On this account" }));
    expect(shown("On this account")).toEqual({ filters: { entity: "user", entityReference: "asha@x.org" } });
    expect(screen.queryByRole("status", { name: "Activity: Sign-ins" })).toBeNull();
  });
});

it("links to the support view and to the user's vets and creches", async () => {
  open();
  await loaded();
  click("Support view");
  expect(currentLocation()).toBe("/dashboard/support-view?username=asha%40x.org");
});

it.each([
  [0, "/dashboard/DetailPage?type=vets&uid=v1"],
  [1, "/dashboard/DetailPage?type=creches&uid=c1"],
])("View Details #%i opens the entity", async (index, url) => {
  open();
  await loaded();
  fireEvent.click(screen.getAllByRole("button", { name: "View Details" })[index]);
  expect(currentLocation()).toBe(url);
});

it("photos open in a preview; broken images are hidden or replaced", async () => {
  open();
  await loaded();
  fireEvent.click(screen.getByRole("img", { name: "Gallery item 2" }));
  const preview = await screen.findByRole("img", { name: "Preview" });
  expect(preview).toHaveAttribute("src", "https://cdn/2.jpg");
  fireEvent.error(preview);
  expect(preview).toHaveAttribute("src", "https://via.placeholder.com/400?text=Image+Not+Found");
  // the open modal hides the page behind it from the accessibility tree
  fireEvent.click(screen.getByRole("img", { name: "Profile", hidden: true }));
  expect(screen.getByRole("img", { name: "Preview" })).toHaveAttribute("src", "https://cdn/asha.jpg");
  fireEvent.error(screen.getByRole("img", { name: "Profile", hidden: true }));
  // display:none drops the accessible name, so look the hidden images up by alt text
  expect(screen.getByAltText("Profile")).toHaveStyle("display: none");
  fireEvent.error(screen.getByAltText("Gallery item 1"));
  expect(screen.getByAltText("Gallery item 1")).toHaveStyle("display: none");
});

it("a reply that arrives after leaving the page is ignored", async () => {
  let reply;
  getUserInfo.mockReturnValue(new Promise((r) => (reply = r)));
  const errors = jest.spyOn(console, "error").mockImplementation(() => {});
  const { unmount } = open();
  unmount();
  await act(async () => reply(USER));
  expect(errors).not.toHaveBeenCalled();
  errors.mockRestore();
});
