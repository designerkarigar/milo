import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { toast } from "react-toastify";
import ReportsQueue from "./ReportsQueue";
import { fetchAllReports, triageReport } from "../../utils/Functions/Admin/reportsAdminApi";
import { fetchUserDisplayNames } from "../../utils/Functions/Users/userDisplayNames";
import { setUserSuspended } from "../../utils/Functions/Admin/userSuspensionApi";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";
import { containerOf } from "../../testSupport/dom";
import { row } from "./PetServices/testing/render";

jest.mock("react-toastify", () => require("./PetServices/testing/mocks").toastMock());
jest.mock("../../utils/Functions/Api/apiClient", () => require("./PetServices/testing/mocks").apiClientMock());
jest.mock("../../utils/Functions/Users/userDisplayNames", () => ({ fetchUserDisplayNames: jest.fn() }));
jest.mock("../../utils/Functions/Admin/reportsAdminApi", () => ({
  ...jest.requireActual("../../utils/Functions/Admin/reportsAdminApi"),
  fetchAllReports: jest.fn(),
  triageReport: jest.fn(),
}));
jest.mock("../../utils/Functions/Admin/userSuspensionApi", () => ({
  ...jest.requireActual("../../utils/Functions/Admin/userSuspensionApi"),
  setUserSuspended: jest.fn(),
}));

const REPORTS = [
  { uid: "r1", toUserName: "bob", fromUserName: "asha", category: "ABUSIVE_MESSAGES", reason: "Swore at me", reportedAt: 2000 },
  { uid: "r2", toUserName: "bob", fromUserName: "carl", category: "STALKER", status: "ACTIONED", reviewedBy: "admin", adminNote: "Warned", reportedAt: 1000 },
  { uid: "r3", toUserName: "dan", category: "OTHER", status: "DISMISSED" },
];

const open = () => renderRoute(<ReportsQueue />, { url: "/dashboard/reports" });
const card = (name) => within(containerOf(screen.getByText(name), ".card"));
const review = async (name = "Bob B") => {
  await screen.findByText(name);
  fireEvent.click(card(name).getByRole("button", { name: "Review reports" }));
};

beforeEach(() => {
  fetchAllReports.mockResolvedValue(REPORTS);
  fetchUserDisplayNames.mockResolvedValue({ bob: "Bob B", asha: "Asha R", admin: "You" });
  triageReport.mockResolvedValue();
});

it("groups reports by the reported user, open ones only by default", async () => {
  open();
  expect(await screen.findByText("Bob B")).toBeInTheDocument();
  expect(fetchUserDisplayNames).toHaveBeenCalledWith(["bob", "asha", undefined, "bob", "carl", "admin", "dan", undefined, undefined]);
  expect(screen.getByText("1 open report(s)")).toBeInTheDocument();
  expect(card("Bob B").getByText("1 open")).toBeInTheDocument();
  expect(card("Bob B").getByText("2 total")).toBeInTheDocument();
  expect(card("Bob B").getByText("Abusive or offensive messages ×1 · Stalking or harassment ×1")).toBeInTheDocument();
  expect(screen.queryByText("dan")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Showing open only" }));
  expect(screen.getByRole("button", { name: "Showing all" })).toHaveAttribute("aria-pressed", "false");
  expect(screen.getByText("dan")).toBeInTheDocument(); // no display name → the userName
});

it("lists a user's reports with who reported and who reviewed them", async () => {
  open();
  await review();
  expect(card("Bob B").getByRole("button", { name: "Hide reports" })).toHaveAttribute("aria-expanded", "true");
  const first = within(row("Swore at me"));
  expect(first.getByText("Asha R")).toBeInTheDocument();
  expect(first.getByText("Open")).toBeInTheDocument();
  expect(first.getByRole("button", { name: "Actioned" })).toBeInTheDocument();
  expect(first.getByRole("button", { name: "Dismiss" })).toBeInTheDocument();
  expect(first.queryByRole("button", { name: "Reopen" })).toBeNull();
  const second = within(row("Stalking or harassment"));
  expect(second.getByText("carl")).toBeInTheDocument();
  expect(second.getByText("by You")).toBeInTheDocument();
  expect(second.getByLabelText("Admin note for report r2")).toHaveValue("Warned");
  expect(second.queryByRole("button", { name: "Actioned" })).toBeNull();
  fireEvent.click(card("Bob B").getByRole("button", { name: "Hide reports" }));
  expect(screen.queryByText("Swore at me")).toBeNull();
});

it("triages a report with the admin's note, then reloads", async () => {
  open();
  await review();
  fireEvent.change(screen.getByLabelText("Admin note for report r1"), { target: { value: "Suspended 7 days" } });
  fireEvent.click(within(row("Swore at me")).getByRole("button", { name: "Actioned" }));
  expect(within(row("Swore at me")).getByRole("button", { name: "Dismiss" })).toBeDisabled();
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Report marked actioned."));
  expect(triageReport).toHaveBeenCalledWith("r1", { status: "ACTIONED", adminNote: "Suspended 7 days" });
  expect(fetchAllReports).toHaveBeenCalledTimes(2);
  fireEvent.click(within(row("Stalking or harassment")).getByRole("button", { name: "Reopen" }));
  await waitFor(() => expect(triageReport).toHaveBeenLastCalledWith("r2", { status: "OPEN", adminNote: "Warned" }));
  expect(toast.success).toHaveBeenLastCalledWith("Report marked open.");
});

it("triage failures are reported and the buttons come back", async () => {
  triageReport.mockRejectedValue(new Error("We couldn't update this report."));
  open();
  await review();
  fireEvent.click(within(row("Swore at me")).getByRole("button", { name: "Dismiss" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("We couldn't update this report."));
  expect(within(row("Swore at me")).getByRole("button", { name: "Dismiss" })).toBeEnabled();
});

it("opens the reported user's admin page", async () => {
  open();
  await screen.findByText("Bob B");
  fireEvent.click(card("Bob B").getByRole("button", { name: "Manage user" }));
  expect(currentLocation()).toBe("/dashboard/manage_user?username=bob");
});

it("suspends the reported member from their card, with a reason", async () => {
  setUserSuspended.mockResolvedValue({ userName: "bob", suspended: true, signInBlocked: true });
  open();
  await screen.findByText("Bob B");
  fireEvent.click(card("Bob B").getByRole("button", { name: "Suspend…" }));
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByRole("heading", { name: "Suspend Bob B" })).toBeInTheDocument();
  fireEvent.change(dialog.getByLabelText("Reason (shown to them)"), { target: { value: "Repeated abuse" } });
  fireEvent.click(dialog.getByRole("button", { name: "Suspend account" }));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Account suspended and signed out everywhere."));
  expect(setUserSuspended).toHaveBeenCalledWith("bob", true, "Repeated abuse");
});

it("empty and failed loads say so", async () => {
  fetchAllReports.mockRejectedValueOnce(new Error("Forbidden")).mockRejectedValueOnce({});
  const { unmount } = open();
  expect(await screen.findByText("No open reports.")).toBeInTheDocument();
  expect(toast.error).toHaveBeenCalledWith("Forbidden");
  fireEvent.click(screen.getByRole("button", { name: "Showing open only" }));
  expect(screen.getByText("No reports yet.")).toBeInTheDocument();
  unmount();
  open();
  await screen.findByText("No open reports.");
  expect(toast.error).toHaveBeenLastCalledWith("We couldn't load reports.");
});
