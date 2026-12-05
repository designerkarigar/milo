import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { toast } from "react-toastify";
import BroadcastConsole from "./BroadcastConsole";
import { runBookingRemindersNow, sendBroadcast } from "../../utils/Functions/Admin/broadcastApi";

jest.mock("react-toastify", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock("../../utils/Functions/Api/apiClient", () => require("../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../../utils/Functions/Admin/broadcastApi", () => ({
  ...jest.requireActual("../../utils/Functions/Admin/broadcastApi"),
  sendBroadcast: jest.fn(),
  runBookingRemindersNow: jest.fn(),
}));

const field = (label) => screen.getByLabelText(label);
const change = (label, value) => fireEvent.change(field(label), { target: { value } });
const preview = () => within(screen.getByLabelText("Notification preview"));
const send = (name = "Send") => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("username", "admin@milo.social");
  window.confirm = jest.fn(() => true);
});

it("starts as a test addressed to the admin, with a live preview", () => {
  render(<BroadcastConsole />);
  expect(field("userName")).toHaveValue("admin@milo.social");
  expect(field("Title")).toHaveValue("Milo");
  expect(preview().getByText("Milo")).toBeInTheDocument();
  expect(preview().getByText("Message")).toBeInTheDocument();
  change("Message", "  Big update!  ");
  change("Image URL (optional, https)", "http://insecure/x.png");
  expect(preview().getByText("Big update!")).toBeInTheDocument();
  expect(preview().queryByRole("img")).toBeNull();
  change("Image URL (optional, https)", "https://cdn/x.png");
  expect(preview().getByRole("img")).toHaveAttribute("src", "https://cdn/x.png");
  expect(screen.getByText("15/240")).toBeInTheDocument();
  change("Title", " ");
  expect(preview().getByText("Title")).toBeInTheDocument();
});

it("validates before sending", () => {
  render(<BroadcastConsole />);
  change("userName", "a@x.org b@x.org");
  change("Title", "");
  change("Image URL (optional, https)", "ftp://x");
  send();
  expect(screen.getByText("Enter exactly one userName.")).toBeInTheDocument();
  expect(screen.getAllByText("Required.")).toHaveLength(2);
  expect(screen.getByText("Must be an https:// URL.")).toBeInTheDocument();
  expect(sendBroadcast).not.toHaveBeenCalled();
});

it("sends to one user and records it in this session's history", async () => {
  sendBroadcast.mockResolvedValue({ summary: "1 delivered" });
  render(<BroadcastConsole />);
  change("Message", "Hello");
  send();
  expect(screen.getByRole("button", { name: "Sending…" })).toBeDisabled();
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Sent — 1 delivered"));
  expect(sendBroadcast).toHaveBeenCalledWith(expect.objectContaining({ audience: "USER", userNames: "admin@milo.social", title: "Milo", body: "Hello" }));
  expect(screen.getByText("Sent this session")).toBeInTheDocument();
  expect(screen.getByText(/→ admin@milo.social/)).toBeInTheDocument();
  expect(window.confirm).not.toHaveBeenCalled();
});

it("several users need at least one name", () => {
  render(<BroadcastConsole />);
  change("Send to", "USERS");
  change("userNames (comma or space separated)", " ");
  change("Message", "Hi");
  send();
  expect(screen.getByText("Enter at least one userName.")).toBeInTheDocument();
});

it("sending to everyone asks for confirmation first", async () => {
  sendBroadcast.mockResolvedValue({ summary: "1200 delivered" });
  render(<BroadcastConsole />);
  change("Send to", "ALL");
  expect(screen.queryByLabelText("userName")).toBeNull();
  change("Message", "We're live in Pune!");
  window.confirm.mockReturnValueOnce(false);
  send("Send to everyone");
  expect(window.confirm).toHaveBeenCalledWith(`Send "Milo" to EVERY Milo user? This can't be undone.`);
  expect(sendBroadcast).not.toHaveBeenCalled();
  send("Send to everyone");
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Sent — 1200 delivered"));
  expect(screen.getByText(/→ Everyone/)).toBeInTheDocument();
});

it("send failures are reported", async () => {
  sendBroadcast.mockRejectedValue(new Error("Forbidden"));
  render(<BroadcastConsole />);
  change("Message", "Hi");
  send();
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Forbidden"));
  expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
  expect(screen.queryByText("Sent this session")).toBeNull();
});

it("choosing a type uses its default title unless a custom one was typed", () => {
  render(<BroadcastConsole />);
  change("Type", "SERVICE_UPDATE");
  expect(field("Title")).toHaveValue("Service update");
  change("Title", "Downtime tonight");
  change("Type", "GENERAL_ANNOUNCEMENT");
  expect(field("Title")).toHaveValue("Downtime tonight");
  change("Title", "");
  change("Type", "SERVICE_UPDATE");
  expect(field("Title")).toHaveValue("Service update");
});

it("'Address to me' resets the audience to the admin", () => {
  render(<BroadcastConsole />);
  change("Send to", "USERS");
  change("userNames (comma or space separated)", "a@x.org, b@x.org");
  fireEvent.click(screen.getByRole("button", { name: "Address to me (test)" }));
  expect(field("Send to")).toHaveValue("USER");
  expect(field("userName")).toHaveValue("admin@milo.social");
});

it("without a stored username there is no test shortcut", () => {
  localStorage.clear();
  render(<BroadcastConsole />);
  expect(screen.queryByRole("button", { name: "Address to me (test)" })).toBeNull();
  expect(field("userName")).toHaveValue("");
});

describe("booking reminders", () => {
  it("runs the reminder scan now and shows what happened", async () => {
    runBookingRemindersNow.mockResolvedValueOnce({ scanned: 40, due: 3, notified: 3 }).mockResolvedValueOnce({ scanned: 40, due: 1, notified: 1 }).mockResolvedValueOnce({ scanned: 40, due: 0, notified: 0 });
    render(<BroadcastConsole />);
    fireEvent.click(screen.getByRole("button", { name: "Run reminders now" }));
    expect(screen.getByRole("button", { name: "Running…" })).toBeDisabled();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Sent 3 reminders."));
    expect(screen.getByRole("status")).toHaveTextContent("scanned 40 · due 3 · newly notified 3");
    fireEvent.click(screen.getByRole("button", { name: "Run reminders now" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Sent 1 reminder."));
    fireEvent.click(screen.getByRole("button", { name: "Run reminders now" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("No reminders were due."));
  });

  it("failures are reported", async () => {
    runBookingRemindersNow.mockRejectedValue(new Error("Job busy"));
    render(<BroadcastConsole />);
    fireEvent.click(screen.getByRole("button", { name: "Run reminders now" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Job busy"));
    expect(screen.getByRole("button", { name: "Run reminders now" })).toBeEnabled();
  });
});
