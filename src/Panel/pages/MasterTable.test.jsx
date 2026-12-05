import React from "react";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { toast } from "react-toastify";
import MasterTable from "./MasterTable";
import { removeRecord, setRecordVerified } from "../../utils/Functions/Admin/adminRecordActions";
import { getVetsPage } from "../../utils/Functions/Vets/getAllVets";
import { getCrechesPage } from "../../utils/Functions/creche/getAllCreches";
import { getUsersPage } from "../../utils/Functions/Users/getAllUsers";
import { getNGOsPage } from "../../utils/Functions/ngo/getNGOs";
import { getServicesPage } from "../../utils/Functions/services/getServices";
import { getPlaces } from "../../utils/Functions/places/getPlaces";
import { setUserSuspended } from "../../utils/Functions/Admin/userSuspensionApi";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";

jest.mock("../../utils/Functions/Vets/getAllVets", () => ({ getVetsPage: jest.fn() }));
jest.mock("../../utils/Functions/creche/getAllCreches", () => ({ getCrechesPage: jest.fn() }));
jest.mock("../../utils/Functions/Users/getAllUsers", () => ({ getUsersPage: jest.fn() }));
jest.mock("../../utils/Functions/ngo/getNGOs", () => ({ getNGOsPage: jest.fn() }));
jest.mock("../../utils/Functions/services/getServices", () => ({ getServicesPage: jest.fn() }));
jest.mock("../../utils/Functions/places/getPlaces", () => ({ getPlaces: jest.fn() }));
jest.mock("react-toastify", () => require("./PetServices/testing/mocks").toastMock());
jest.mock("../../utils/Functions/Api/apiClient", () => require("./PetServices/testing/mocks").apiClientMock());
jest.mock("../../utils/Functions/Admin/userSuspensionApi", () => ({
  ...jest.requireActual("../../utils/Functions/Admin/userSuspensionApi"),
  setUserSuspended: jest.fn(),
}));
jest.mock("../../utils/Functions/Admin/adminRecordActions", () => ({
  ...jest.requireActual("../../utils/Functions/Admin/adminRecordActions"),
  setRecordVerified: jest.fn(),
  removeRecord: jest.fn(),
}));

const open = (type) => renderRoute(<MasterTable type={type} />, { url: "/dashboard/table" });
const status = () => screen.getByRole("status");
// jsdom has no layout, so the table always counts as "near the bottom": every page loads as soon as the previous one lands.
const frames = () => act(() => new Promise((r) => setTimeout(r, 20)));

it("vets: loads page after page until the last, then opens a vet", async () => {
  getVetsPage.mockImplementation((pageNo) => Promise.resolve(pageNo === 0 ? { items: [{ uid: "v1", name: "Dr Rao", clinicName: "Happy Paws", verified: true }], hasMore: true } : { items: [{ uid: "v2", name: "Dr Iyer" }, { uid: "v1", name: "dupe" }], hasMore: false }));
  open("vets");
  expect(await screen.findByText("Dr Iyer")).toBeInTheDocument();
  expect(getVetsPage).toHaveBeenCalledWith(0, 50);
  expect(getVetsPage).toHaveBeenCalledWith(1, 50);
  expect(status()).toHaveTextContent("2 loaded · all loaded");
  expect(screen.queryByText("dupe")).toBeNull();
  fireEvent.click(screen.getByText("Happy Paws"));
  expect(currentLocation()).toBe("/dashboard/DetailPage?type=vets&uid=v1");
});

it("a failed page pauses loading until Retry", async () => {
  getVetsPage
    .mockResolvedValueOnce({ items: [{ uid: "v1", name: "Dr Rao" }], hasMore: true })
    .mockRejectedValueOnce(new Error("Gateway timeout"))
    .mockResolvedValueOnce({ items: [{ uid: "v2", name: "Dr Iyer" }], hasMore: false });
  open("vets");
  expect(await screen.findByText("Gateway timeout")).toBeInTheDocument();
  expect(status()).toHaveTextContent("1 loaded · scroll for more");
  await frames();
  expect(getVetsPage).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByText("Dr Iyer")).toBeInTheDocument();
  expect(screen.queryByText("Gateway timeout")).toBeNull();
});

it("while a page is loading the status says so and Load all waits", async () => {
  getVetsPage.mockResolvedValueOnce({ items: [{ uid: "v1", name: "Dr Rao" }], hasMore: true }).mockReturnValueOnce(new Promise(() => {}));
  open("vets");
  await screen.findByText("Dr Rao");
  await frames();
  expect(status()).toHaveTextContent("1 loaded · loading more…");
  expect(screen.getByRole("button", { name: "Load all (for filtering)" })).toBeDisabled();
});

it.each([
  ["creche", getCrechesPage, { uid: "c1", crecheName: "Paws Inn" }, "Paws Inn", "/dashboard/DetailPage?type=creches&uid=c1"],
  ["serviceProviders", getServicesPage, { uid: "s1", name: "Groom Bros", serviceType: "GROOMING" }, "Groom Bros", "/dashboard/DetailPage?type=serviceProviders&uid=s1"],
  ["ngo", getNGOsPage, { uid: "n1", name: "Save Strays" }, "Save Strays", "/dashboard/DetailPage?type=ngo&uid=n1"],
  ["users", getUsersPage, { userName: "asha", name: "Asha Rao" }, "Asha Rao", "/dashboard/manage_user?username=asha"],
  ["unknown", getVetsPage, { uid: "v9", name: "Fallback vet" }, "Fallback vet", "/dashboard/DetailPage?type=vets&uid=v9"],
])("%s table opens the right detail page", async (type, loader, record, text, url) => {
  loader.mockResolvedValue({ items: [record], hasMore: false });
  open(type);
  fireEvent.click(await screen.findByText(text));
  expect(currentLocation()).toBe(url);
});

it("users without a real userName are keyed by uid", async () => {
  getUsersPage.mockResolvedValue({ items: [{ uid: "u1", userName: "N/A", name: "No handle" }, { uid: "u2", name: "Also none" }], hasMore: false });
  open("users");
  expect(await screen.findByText("Also none")).toBeInTheDocument();
  expect(screen.getByText("No handle")).toBeInTheDocument();
});

describe("row actions", () => {
  beforeEach(() => {
    setRecordVerified.mockResolvedValue();
    removeRecord.mockResolvedValue();
    window.confirm = jest.fn(() => true);
    window.prompt = jest.fn(() => "Closed down");
  });

  it("vets: verify / unverify / delete in place, without opening the row or reloading", async () => {
    getVetsPage.mockResolvedValue({ items: [{ uid: "v1", name: "Dr Rao", verified: true }, { uid: "v2", name: "Dr Iyer" }], hasMore: false });
    open("vets");
    await screen.findByText("Dr Iyer");
    expect(screen.getByRole("columnheader", { name: "Actions" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Verify Dr Iyer" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Vet verified."));
    expect(setRecordVerified).toHaveBeenCalledWith("vets", "v2", true, "");
    expect(screen.getByRole("button", { name: "Unverify Dr Iyer" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Unverify Dr Rao" }));
    expect(await screen.findByRole("button", { name: "Verify Dr Rao" })).toBeInTheDocument();
    expect(setRecordVerified).toHaveBeenLastCalledWith("vets", "v1", false, "Closed down");

    fireEvent.click(screen.getByRole("button", { name: "Delete Dr Rao" }));
    await waitFor(() => expect(screen.queryByText("Dr Rao")).toBeNull());
    expect(removeRecord).toHaveBeenCalledWith("vets", "v1");
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("upcoming bookings are cancelled"));
    expect(status()).toHaveTextContent("1 loaded");

    // No button click or Enter opened a detail page (navigating away would render the location probe).
    fireEvent.keyDown(screen.getByRole("button", { name: "Delete Dr Iyer" }), { key: "Enter" });
    expect(screen.queryByTestId("location")).toBeNull();
    expect(getVetsPage).toHaveBeenCalledTimes(1);
  });

  it("creches are named by crecheName; a failed delete keeps the row", async () => {
    removeRecord.mockRejectedValue(new Error("Not authorized to remove this service."));
    getCrechesPage.mockResolvedValue({ items: [{ uid: "c1", crecheName: "Paws Inn" }], hasMore: false });
    open("creche");
    fireEvent.click(await screen.findByRole("button", { name: "Delete Paws Inn" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Not authorized to remove this service."));
    expect(removeRecord).toHaveBeenCalledWith("creche", "c1");
    expect(screen.getByText("Paws Inn")).toBeInTheDocument();
  });

  it("places: unverify confirms (no reason) and moves the place back to pending; delete warns it is permanent", async () => {
    getPlaces.mockResolvedValue([{ uid: "p1", name: "Dog Park", status: "PUBLISHED" }]);
    open("places");
    fireEvent.click(await screen.findByRole("button", { name: "Unverify Dog Park" }));
    expect(await screen.findByText("PENDING_REVIEW")).toBeInTheDocument();
    expect(setRecordVerified).toHaveBeenCalledWith("places", "p1", false, "");
    expect(window.prompt).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete Dog Park" }));
    expect(window.confirm).toHaveBeenLastCalledWith('Delete place "Dog Park"? This can\'t be undone.');
  });

  it("users: Suspend… / Lift suspension in place without opening the row; admins get none; no verify/delete", async () => {
    setUserSuspended
      .mockResolvedValueOnce({ userName: "asha", suspended: true, signInBlocked: true })
      .mockResolvedValueOnce({ userName: "ravi", suspended: false, signInBlocked: true });
    getUsersPage.mockResolvedValue({
      items: [
        { userName: "asha", name: "Asha Rao" },
        { userName: "ravi", name: "Ravi K", suspended: true },
        { userName: "boss", name: "Admin Person", isAdmin: true },
      ],
      hasMore: false,
    });
    open("users");
    await screen.findByText("Asha Rao");
    expect(screen.getByRole("columnheader", { name: "Actions" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Delete|Verify/ })).toBeNull();
    expect(within(screen.getByRole("group", { name: "Actions for Admin Person" })).queryByRole("button")).toBeNull();

    fireEvent.click(within(screen.getByRole("group", { name: "Actions for Asha Rao" })).getByRole("button", { name: "Suspend…" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Reason (shown to them)"), { target: { value: "Spam" } });
    fireEvent.keyDown(within(dialog).getByLabelText("Reason (shown to them)"), { key: "Enter" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Suspend account" }));
    await waitFor(() => expect(setUserSuspended).toHaveBeenCalledWith("asha", true, "Spam"));
    expect(await within(screen.getByRole("group", { name: "Actions for Asha Rao" })).findByRole("button", { name: "Lift suspension" })).toBeInTheDocument();

    fireEvent.click(within(screen.getByRole("group", { name: "Actions for Ravi K" })).getByRole("button", { name: "Lift suspension" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Lift suspension" }));
    await waitFor(() => expect(setUserSuspended).toHaveBeenLastCalledWith("ravi", false, ""));
    expect(await within(screen.getByRole("group", { name: "Actions for Ravi K" })).findByRole("button", { name: "Suspend…" })).toBeInTheDocument();

    // Neither the buttons nor the dialog opened Manage user, and nothing reloaded.
    expect(screen.queryByTestId("location")).toBeNull();
    expect(getUsersPage).toHaveBeenCalledTimes(1);
  });
});

it("places load in one read; the review queue starts filtered to pending places", async () => {
  getPlaces.mockResolvedValue([
    { uid: "p1", name: "Dog Park", status: "PUBLISHED" },
    { uid: "p2", name: "Pet Cafe", status: "PENDING_REVIEW" },
  ]);
  const { unmount } = open("places");
  expect(await screen.findByText("Dog Park")).toBeInTheDocument();
  expect(status()).toHaveTextContent("2 loaded · all loaded");
  unmount();
  open("placesPending");
  expect(await screen.findByText("Pet Cafe")).toBeInTheDocument();
  expect(screen.queryByText("Dog Park")).toBeNull();
  expect(screen.getByLabelText("Filter Status (equals)")).toHaveValue("PENDING_REVIEW");
  fireEvent.click(screen.getByText("Pet Cafe"));
  expect(currentLocation()).toBe("/dashboard/DetailPage?type=places&uid=p2");
});
