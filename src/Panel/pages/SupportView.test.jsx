import React from "react";
import { fireEvent, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import SupportView from "./SupportView";
import { loadSupportView } from "../../utils/Functions/Admin/supportViewApi";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";
import { containerOf } from "../../testSupport/dom";

jest.mock("../../utils/Functions/Admin/supportViewApi", () => ({ loadSupportView: jest.fn() }));

const rows = (list = [], error) => ({ rows: list, ...(error ? { error } : {}) });
const VIEW = {
  profile: rows([{ userName: "asha", firstName: "Asha", lastName: "Rao", verified: true, location: { city: "Pune", state: "MH" }, crdt: 0 }]),
  pets: rows([{ uid: "p1", name: "Rex", petType: "Dog", breed: "Beagle", matchingDiscoveryEnabled: true, availableForAdoption: true }, { uid: "p2" }]),
  bookingsMade: rows([{ uid: "b1", bookingDate: 0, serviceType: "VET", bookingStatus: "CONFIRMED" }]),
  bookingsReceived: rows([{ uid: "b2", bookingDate: 0, serviceType: "DAYCARE", userName: "carl" }]),
  listings: rows([{ uid: "l1", type: "Vet clinic", name: "Happy Paws", verified: true }, { uid: "l2", type: "Pet shop", name: "Paws Mart", verified: false }]),
  lostFound: rows([], "Forbidden"),
  inbox: rows([{ notificationId: "n1", title: "Welcome", body: "Hi Asha", isRead: false, createdAt: "2026-11-01T10:00:00Z" }, { id: "n2", title: "Read one", body: "Old", isRead: true }]),
};

const open = (url = "/dashboard/support-view?username=asha") => renderRoute(<SupportView />, { url, path: "/dashboard/support-view", history: ["/dashboard/manage_user"] });
const acknowledge = () => fireEvent.click(screen.getByLabelText("I have a support reason to view this user's data"));
const section = (title) => within(containerOf(screen.getByText(title), ".card"));

beforeEach(() => loadSupportView.mockResolvedValue(VIEW));

it("needs a userName and an explicit support reason before loading anything", () => {
  open("/dashboard/support-view");
  const submit = screen.getByRole("button", { name: "Open" });
  expect(submit).toBeDisabled();
  fireEvent.change(screen.getByLabelText("userName"), { target: { value: "asha" } });
  expect(submit).toBeDisabled();
  acknowledge();
  expect(submit).toBeEnabled();
  fireEvent.change(screen.getByLabelText("userName"), { target: { value: "bob" } }); // a new user needs a new reason
  expect(screen.getByLabelText("I have a support reason to view this user's data")).not.toBeChecked();
  fireEvent.submit(submit.form);
  expect(loadSupportView).not.toHaveBeenCalled();
});

it("opens the user from the URL and shows each section as the user sees it", async () => {
  let finish;
  loadSupportView.mockReturnValue(new Promise((r) => (finish = r)));
  open();
  expect(screen.getByLabelText("userName")).toHaveValue("asha");
  acknowledge();
  fireEvent.click(screen.getByRole("button", { name: "Open" }));
  expect(screen.getByRole("button", { name: "Loading…" })).toBeDisabled();
  finish(VIEW);
  expect(await screen.findByRole("heading", { name: "Asha Rao verified" })).toBeInTheDocument();
  expect(loadSupportView).toHaveBeenCalledWith("asha");
  expect(screen.getByText(/^asha · Pune, MH · joined —$/)).toBeInTheDocument();
  expect(section("Pets").getByText("Rex · Dog · Beagle · in matching · up for adoption")).toBeInTheDocument();
  expect(section("Pets").getByText("(2)")).toBeInTheDocument();
  expect(section("Bookings made").getByText("CONFIRMED")).toBeInTheDocument();
  expect(section("Bookings received (as provider)").getByText(/DAYCARE from carl/)).toBeInTheDocument();
  expect(section("Bookings received (as provider)").getByText("—")).toBeInTheDocument();
  expect(section("Business listings").getByText("unverified")).toBeInTheDocument();
  expect(section("Lost & Found reports").getByText("Forbidden")).toBeInTheDocument();
  expect(section("Lost & Found reports").queryByText("No reports.")).toBeNull();
  expect(section("Notification inbox (latest 20)").getByText(/^● /)).toBeInTheDocument();
});

it("empty sections and a user with no name or location", async () => {
  loadSupportView.mockResolvedValue({ ...VIEW, profile: rows([{ userName: "asha" }]), pets: rows(), bookingsMade: rows(), bookingsReceived: rows(), listings: rows(), lostFound: rows(), inbox: rows() });
  open();
  acknowledge();
  fireEvent.click(screen.getByRole("button", { name: "Open" }));
  expect(await screen.findByRole("heading", { name: "asha" })).toBeInTheDocument();
  expect(screen.getByText(/no location/)).toBeInTheDocument();
  ["No pets.", "No bookings.", "None.", "No listings.", "No reports.", "Inbox empty."].forEach((t) => expect(screen.getByText(t)).toBeInTheDocument());
});

it("an unknown user, and a profile that couldn't be read, are told apart", async () => {
  loadSupportView.mockResolvedValueOnce({ notFound: true, profile: rows() }).mockResolvedValueOnce({ notFound: true, profile: rows([], "Not authorised") });
  open();
  acknowledge();
  fireEvent.click(screen.getByRole("button", { name: "Open" }));
  expect(await screen.findByText("No user with userName “asha”.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Open" }));
  expect(await screen.findByText("Couldn't load “asha”: Not authorised")).toBeInTheDocument();
});

it("Back returns to the previous page", () => {
  open();
  fireEvent.click(screen.getByRole("button", { name: "← Back" }));
  expect(currentLocation()).toBe("/dashboard/manage_user");
});
