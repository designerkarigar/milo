import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Events } from "./Events";
import EventView from "../SinglePages/EventView";
import { deleteEvent, getEventById, getEvents, updateEvent, uploadEvent } from "../../utils/Functions/Events/events";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";
import { fileInputs } from "../../testSupport/dom";

jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("../../utils/Functions/Events/events", () => ({ getEvents: jest.fn(), getEventById: jest.fn(), uploadEvent: jest.fn(), updateEvent: jest.fn(), deleteEvent: jest.fn() }));

const event = (i, over = {}) => ({ uid: `e${i}`, name: `Event ${i}`, description: `About ${i}`, place: "Pune", time: "10:00", date: "2026-12-20", ticketPrice: "₹100", contactPerson: "Asha", contactDetails: "98765", ...over });

beforeEach(() => {
  window.alert = jest.fn();
  window.confirm = jest.fn(() => true);
});

describe("public events list", () => {
  it("lists the first page and opens details", async () => {
    getEvents.mockResolvedValue([event(1), event(2)]);
    render(<Events />);
    expect(await screen.findByText("Event 1")).toBeInTheDocument();
    expect(getEvents).toHaveBeenCalledWith(0, 5);
    expect(screen.getByText("About 2")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load more events" })).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: "Read more" })[0]);
    expect(await screen.findByText("Event Details")).toBeInTheDocument();
    expect(screen.getByText("₹100")).toBeInTheDocument();
    expect(screen.getByText("98765")).toBeInTheDocument();
  });

  it("loads more events while full pages keep coming", async () => {
    getEvents.mockImplementation((page) => Promise.resolve(page === 0 ? [1, 2, 3, 4, 5].map((i) => event(i)) : [event(6)]));
    render(<Events />);
    fireEvent.click(await screen.findByRole("button", { name: "Load more events" }));
    expect(await screen.findByText("Event 6")).toBeInTheDocument();
    expect(getEvents).toHaveBeenLastCalledWith(1, 5);
    expect(screen.queryByRole("button", { name: "Load more events" })).toBeNull();
  });

  it("network errors are reported", async () => {
    jest.spyOn(console, "log").mockImplementation(() => {});
    getEvents.mockRejectedValueOnce(new Error("down"));
    render(<Events />);
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith("Network error, please try again later"));
    cleanup();

    getEvents.mockResolvedValueOnce([1, 2, 3, 4, 5].map((i) => event(i))).mockRejectedValueOnce(new Error("down"));
    render(<Events />);
    fireEvent.click(await screen.findByRole("button", { name: "Load more events" }));
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith("Network error"));
    expect(screen.getByRole("button", { name: "Load more events" })).toBeEnabled();
  });
});

describe("admin event editor", () => {
  const open = (id) => renderRoute(<EventView />, { url: `/dashboard/event?id=${id}`, path: "/dashboard/event" });
  const save = () => fireEvent.click(screen.getByRole("button", { name: "Save" }));

  it("creates a new event; there is nothing to delete yet", async () => {
    uploadEvent.mockResolvedValue({});
    open("0");
    expect(screen.getByText("Create Event")).toBeInTheDocument();
    expect(getEventById).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Pet fair" } });
    fireEvent.change(screen.getByLabelText("Contact Details"), { target: { value: "98765" } });
    save();
    await waitFor(() => expect(currentLocation()).toBe("/dashboard/portal_events"));
    expect(uploadEvent).toHaveBeenCalledWith(expect.objectContaining({ name: "Pet fair", contactDetails: "98765" }));
    expect(window.alert).toHaveBeenCalledWith("Event created successfully");
  });

  it("pressing Enter submits through the same path without reloading", async () => {
    uploadEvent.mockResolvedValue({});
    open("0");
    const submitEvent = new Event("submit", { bubbles: true, cancelable: true });
    screen.getByLabelText("Name").form.dispatchEvent(submitEvent);
    expect(submitEvent.defaultPrevented).toBe(true);
    await waitFor(() => expect(uploadEvent).toHaveBeenCalledTimes(1));
  });

  it("edits an existing event", async () => {
    getEventById.mockResolvedValue(event(1));
    updateEvent.mockResolvedValue({});
    open("e1");
    expect(await screen.findByDisplayValue("Event 1")).toBeInTheDocument();
    expect(screen.getByText("Edit Event")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Price"), { target: { value: "Free" } });
    save();
    await waitFor(() => expect(currentLocation()).toBe("/dashboard/portal_events"));
    expect(updateEvent).toHaveBeenCalledWith(expect.objectContaining({ ticketPrice: "Free" }), "e1");
    expect(window.alert).toHaveBeenCalledWith("Event updated successfully");
  });

  it("save and load errors show their message", async () => {
    getEventById.mockRejectedValueOnce(new Error("Event not found"));
    open("e9");
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith("Event not found"));
    cleanup();

    uploadEvent.mockRejectedValue(new Error("Name is required"));
    open("0");
    save();
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith("Name is required"));
    cleanup();

    getEventById.mockResolvedValue(event(1));
    updateEvent.mockRejectedValue("plain failure");
    open("e1");
    await screen.findByDisplayValue("Event 1");
    save();
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith("plain failure"));
  });

  it("delete asks first", async () => {
    getEventById.mockResolvedValue(event(1));
    deleteEvent.mockRejectedValueOnce(new Error("In use")).mockResolvedValueOnce({});
    open("e1");
    await screen.findByDisplayValue("Event 1");
    window.confirm.mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(window.confirm).toHaveBeenCalledWith(`Delete "Event 1"? This can't be undone.`);
    expect(deleteEvent).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith("In use"));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(currentLocation()).toBe("/dashboard/portal_events"));
    expect(deleteEvent).toHaveBeenCalledWith("e1");
  });

  it("picks a cover image as base64; cancelling the picker is harmless", async () => {
    uploadEvent.mockReturnValue(new Promise(() => {})); // stay on the page while the FileReader finishes
    open("0");
    fireEvent.change(fileInputs()[0], { target: { files: [] } });
    fireEvent.change(fileInputs()[0], { target: { files: [new File(["hi"], "cover.png", { type: "image/png" })] } });
    await waitFor(() => {
      save();
      expect(uploadEvent).toHaveBeenLastCalledWith(expect.objectContaining({ coverImage: "aGk=" }));
    });
  });
});
