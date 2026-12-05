import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import AccountSuspendedNotice from "./AccountSuspendedNotice";
import { useAuth } from "../../contexts/AuthContext";
import { announceAccountSuspended, announceIfRecordSuspended, noticeAccountSuspension } from "../../utils/Functions/Users/accountSuspension";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));

const signOut = jest.fn();
const originalLocation = window.location;

beforeEach(() => {
  useAuth.mockReturnValue({ signOut });
  signOut.mockResolvedValue();
  delete window.location;
  window.location = { assign: jest.fn() };
});
afterEach(() => {
  window.location = originalLocation;
});

it("stays hidden until a suspension is announced, then shows the reason and focuses Sign out", async () => {
  render(<AccountSuspendedNotice />);
  expect(screen.queryByRole("alertdialog")).toBeNull();
  act(() => announceAccountSuspended("Repeated scam listings"));
  const dialog = await screen.findByRole("alertdialog", { name: "Your account is suspended" });
  expect(dialog).toHaveTextContent("Reason: Repeated scam listings");
  expect(screen.getByRole("button", { name: "Sign out" })).toHaveFocus();
});

it("signing out ends the session and goes home", async () => {
  render(<AccountSuspendedNotice />);
  act(() => announceAccountSuspended(""));
  expect(await screen.findByRole("alertdialog")).not.toHaveTextContent("Reason:");
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await waitFor(() => expect(window.location.assign).toHaveBeenCalledWith("/home"));
  expect(signOut).toHaveBeenCalled();
});

it("an API refusal with accountSuspended opens it; other responses pass through untouched", async () => {
  render(<AccountSuspendedNotice />);
  const fine = { data: { response: { status: "ok", record: [] } } };
  expect(noticeAccountSuspension(fine)).toBe(fine);
  expect(noticeAccountSuspension(undefined)).toBeUndefined();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  const refused = { data: { response: { status: "error", message: "Your account is suspended.", accountSuspended: true, reason: "Spam" } } };
  act(() => {
    expect(noticeAccountSuspension(refused)).toBe(refused);
  });
  expect(await screen.findByRole("alertdialog")).toHaveTextContent("Reason: Spam");
});

it("a suspended /loggedInUser record opens it too", async () => {
  render(<AccountSuspendedNotice />);
  expect(announceIfRecordSuspended({ userName: "bob" })).toBe(false);
  expect(announceIfRecordSuspended(null)).toBe(false);
  expect(screen.queryByRole("alertdialog")).toBeNull();
  let result;
  act(() => {
    result = announceIfRecordSuspended({ userName: "bob", suspended: true, suspension: { reason: "Abuse" } });
  });
  expect(result).toBe(true);
  expect(await screen.findByRole("alertdialog")).toHaveTextContent("Reason: Abuse");
});
