import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { toast } from "react-toastify";
import { ReportUserButton } from "./ReportUserButton";
import { reportUser } from "../../utils/Functions/Users/reportUserApi";

jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), success: jest.fn() } }));
jest.mock("../../utils/Functions/Api/apiClient", () => require("../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../../utils/Functions/Users/reportUserApi", () => ({ ...jest.requireActual("../../utils/Functions/Users/reportUserApi"), reportUser: jest.fn() }));

const openDialog = (props = {}) => {
  render(<ReportUserButton userName="bob@x.org" displayName="Bob" {...props} />);
  fireEvent.click(screen.getByRole("button", { name: props.label || "Report" }));
};
const dialog = () => within(screen.getByRole("dialog"));

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("username", "me@x.org");
});

it("renders nothing for my own content or an unknown user", () => {
  const { rerender } = render(<ReportUserButton userName="me@x.org" />);
  expect(screen.queryByRole("button")).toBeNull();
  rerender(<ReportUserButton userName="" />);
  expect(screen.queryByRole("button")).toBeNull();
});

it("opens a private report form focused on the first reason", () => {
  openDialog({ className: "x-link", label: "Report user" });
  expect(screen.getByRole("dialog", { name: "Report Bob" })).toBeInTheDocument();
  expect(dialog().getByText(/Reports are private/)).toBeInTheDocument();
  expect(dialog().getByRole("radio", { name: "Abusive or offensive messages" })).toHaveFocus();
  expect(screen.getByRole("button", { name: "Report user" })).toHaveClass("x-link");
});

it("needs a reason, and details for 'Something else'", async () => {
  openDialog({ displayName: "" });
  expect(screen.getByRole("dialog", { name: "Report this user" })).toBeInTheDocument();
  fireEvent.click(dialog().getByRole("button", { name: "Send report" }));
  expect(dialog().getByRole("alert")).toHaveTextContent("Choose what happened.");
  fireEvent.click(dialog().getByRole("radio", { name: "Something else" }));
  expect(dialog().getByLabelText("Details *")).toBeInTheDocument();
  fireEvent.click(dialog().getByRole("button", { name: "Send report" }));
  expect(dialog().getByRole("alert")).toHaveTextContent("Tell us briefly what happened.");
  expect(dialog().getByLabelText("Details *")).toHaveAttribute("aria-invalid", "true");
  expect(reportUser).not.toHaveBeenCalled();
});

it("sends the report and closes", async () => {
  reportUser.mockResolvedValue({});
  openDialog();
  fireEvent.click(dialog().getByRole("radio", { name: "Stalking or harassment" }));
  fireEvent.change(dialog().getByLabelText("Details (optional)"), { target: { value: "Follows me around" } });
  fireEvent.click(dialog().getByRole("button", { name: "Send report" }));
  expect(dialog().getByRole("button", { name: "Sending…" })).toBeDisabled();
  expect(dialog().getByRole("button", { name: "Cancel" })).toBeDisabled();
  fireEvent.keyDown(window, { key: "Escape" }); // ignored while sending
  fireEvent.click(screen.getByRole("presentation"));
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(reportUser).toHaveBeenCalledWith("bob@x.org", { category: "STALKER", reason: "Follows me around" });
  expect(toast.success).toHaveBeenCalledWith("Thanks — our team will review your report.");
});

it("a failed report keeps the form to retry", async () => {
  reportUser.mockRejectedValue(new Error("Already reported"));
  openDialog();
  fireEvent.click(dialog().getByRole("radio", { name: "Abusive behaviour" }));
  fireEvent.click(dialog().getByRole("button", { name: "Send report" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Already reported"));
  expect(dialog().getByRole("button", { name: "Send report" })).toBeEnabled();
});

it("Escape, the backdrop, × and Cancel all close it", () => {
  openDialog();
  fireEvent.keyDown(window, { key: "Enter" });
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  ["presentation", "Close", "Cancel"].forEach((how) => {
    fireEvent.click(screen.getByRole("button", { name: "Report" }));
    fireEvent.click(how === "presentation" ? screen.getByRole("presentation") : screen.getByRole("button", { name: how }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

it("clicks inside the dialog don't close it", () => {
  openDialog();
  fireEvent.click(dialog().getByText(/Reports are private/));
  expect(screen.getByRole("dialog")).toBeInTheDocument();
});
