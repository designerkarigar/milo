import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { AddressesSection } from "./AddressesSection";
import { formatLocation, toLocationForm, validateAddress, validateProfile } from "./profileValidation";
import { addAddress, deleteAddress, fetchMyAddresses, updateAddress } from "../../utils/Functions/Addresses/addressesApi";
import { fetchCities, fetchCountries, fetchStates } from "../../utils/Functions/Lookup/locationLookup";
import { getCurrentCoordinates } from "../../utils/Functions/Others/getCurrentCoordinates";
import { toast } from "react-toastify";
import { containerOf, elementBySelector } from "../../testSupport/dom";

jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), success: jest.fn() } }));
jest.mock("../../utils/Functions/Addresses/addressesApi", () => ({ addAddress: jest.fn(), deleteAddress: jest.fn(), fetchMyAddresses: jest.fn(), updateAddress: jest.fn() }));
jest.mock("../../utils/Functions/Lookup/locationLookup", () => ({ fetchCountries: jest.fn(), fetchStates: jest.fn(), fetchCities: jest.fn() }));
jest.mock("../../utils/Functions/Others/getCurrentCoordinates", () => ({ getCurrentCoordinates: jest.fn() }));

const HOME = { name: "Home", location: { address: "12 MG Road", city: "Pune", state: "MH", zip: "411001", country: "India" } };
const card = (name) => containerOf(screen.getByRole("heading", { name }), ".pf-card");

beforeEach(() => {
  fetchMyAddresses.mockResolvedValue([HOME]);
  fetchCountries.mockResolvedValue(["India"]);
  fetchStates.mockResolvedValue(["MH"]);
  fetchCities.mockResolvedValue(["Pune"]);
  window.confirm = jest.fn(() => true);
});

describe("profile validation", () => {
  it("profile: first name, phone shape, about length", () => {
    expect(validateProfile({ firstName: " ", mobile: "abc", about: "x".repeat(501) })).toEqual({ firstName: "First name is required.", mobile: "Enter a valid phone number.", about: "Keep it under 500 characters." });
    expect(validateProfile({ firstName: "A", mobile: "+91 (98) 765-43210" })).toEqual({});
    expect(validateProfile({ firstName: "A", mobile: "12" }).mobile).toBeDefined();
  });

  it("address: name rules and required location parts", () => {
    expect(validateAddress({ name: "", location: {} })).toEqual({ name: "Give this address a name, e.g. Home.", city: "Required.", state: "Required.", country: "Required." });
    expect(validateAddress({ name: "x".repeat(41), location: HOME.location }).name).toBe("Keep the name under 40 characters.");
    expect(validateAddress({ name: "home", location: HOME.location }, ["Home"]).name).toBe("You already have an address with this name.");
    expect(validateAddress(HOME)).toEqual({});
  });

  it("location helpers", () => {
    expect(formatLocation(HOME.location)).toBe("12 MG Road, Pune, MH 411001, India");
    expect(formatLocation(null)).toBe("");
    expect(toLocationForm({ city: "Pune", lat: null, extra: 1 })).toEqual({ address: "", city: "Pune", state: "", zip: "", country: "", lat: "", long: "" });
  });
});

describe("addresses section", () => {
  it("lists saved addresses", async () => {
    render(<AddressesSection />);
    expect(await screen.findByText("12 MG Road, Pune, MH 411001, India")).toBeInTheDocument();
  });

  it("empty and failing lists", async () => {
    fetchMyAddresses.mockResolvedValueOnce([{ name: "Bare" }]);
    render(<AddressesSection />);
    expect(await screen.findByText("No location details")).toBeInTheDocument();
    cleanup();
    fetchMyAddresses.mockRejectedValueOnce(new Error("x"));
    render(<AddressesSection />);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("We couldn't load your addresses."));
    expect(screen.getByText("No saved addresses yet.")).toBeInTheDocument();
  });

  it("add: suggests the first free preset name, validates, then saves and reloads", async () => {
    addAddress.mockResolvedValue({});
    render(<AddressesSection />);
    await screen.findByText(/MG Road/);
    fireEvent.click(screen.getByRole("button", { name: "+ Add address" }));
    expect(screen.getByRole('textbox', { name: /^Name/ })).toHaveValue("Work");
    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    fireEvent.click(screen.getByRole("button", { name: "Add address" }));
    expect(await screen.findByText("You already have an address with this name.")).toBeInTheDocument();
    expect(screen.getAllByText("Required.")).toHaveLength(3);
    expect(addAddress).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Other" }));
    fireEvent.change(screen.getByLabelText(/^City/), { target: { value: "Goa" } });
    fireEvent.change(screen.getByLabelText(/^State/), { target: { value: "GA" } });
    fireEvent.change(screen.getByLabelText(/^Country/), { target: { value: "India" } });
    fetchMyAddresses.mockResolvedValue([HOME, { name: "Other", location: { city: "Goa", state: "GA", country: "India" } }]);
    fireEvent.click(screen.getByRole("button", { name: "Add address" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Address added."));
    expect(addAddress).toHaveBeenCalledWith({ name: "Other", location: expect.objectContaining({ city: "Goa", state: "GA", country: "India" }) });
    expect(await screen.findByText("Goa, GA, India")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add address" })).toBeNull();
  });

  it("add with every preset taken starts blank; cancel closes the form", async () => {
    fetchMyAddresses.mockResolvedValue(["Home", "Work", "Other"].map((name) => ({ name, location: {} })));
    render(<AddressesSection />);
    await screen.findByRole("heading", { name: "Work" });
    fireEvent.click(screen.getByRole("button", { name: "+ Add address" }));
    expect(screen.getByRole('textbox', { name: /^Name/ })).toHaveValue("");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole('textbox', { name: /^Name/ })).toBeNull();
  });

  it("edit changes only the location; failures are reported", async () => {
    updateAddress.mockRejectedValueOnce(new Error("Server busy")).mockResolvedValueOnce({});
    render(<AddressesSection />);
    await screen.findByText(/MG Road/);
    fireEvent.click(within(card("Home")).getByRole("button", { name: "Edit" }));
    expect(screen.getByRole("heading", { name: "Edit “Home”" })).toBeInTheDocument();
    expect(screen.getByLabelText(/^City/)).toHaveValue("Pune");
    fireEvent.change(screen.getByLabelText(/^City/), { target: { value: "Mumbai" } });
    fireEvent.click(screen.getByRole("button", { name: "Save address" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Server busy"));
    fireEvent.click(screen.getByRole("button", { name: "Save address" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Address updated."));
    expect(updateAddress).toHaveBeenLastCalledWith("Home", expect.objectContaining({ city: "Mumbai" }));
  });

  it("delete asks first; failures are reported", async () => {
    deleteAddress.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("Nope"));
    render(<AddressesSection />);
    await screen.findByText(/MG Road/);
    window.confirm.mockReturnValueOnce(false);
    fireEvent.click(within(card("Home")).getByRole("button", { name: "Delete" }));
    expect(deleteAddress).not.toHaveBeenCalled();
    fireEvent.click(within(card("Home")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Address deleted."));
    expect(deleteAddress).toHaveBeenCalledWith("Home");
    await screen.findByText(/MG Road/);
    fireEvent.click(within(card("Home")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Nope"));
  });

  it("location fields: suggestions cascade and 'use my location' stores coordinates", async () => {
    getCurrentCoordinates.mockResolvedValueOnce({ lat: 18.52043, long: 73.85674 }).mockRejectedValueOnce(new Error("Location blocked"));
    render(<AddressesSection />);
    await screen.findByText(/MG Road/);
    fireEvent.click(within(card("Home")).getByRole("button", { name: "Edit" }));
    await waitFor(() => expect(fetchCities).toHaveBeenCalledWith("India", "MH"));
    expect(elementBySelector("#addr-city-options option[value='Pune']")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Use my current location" }));
    expect(await screen.findByText(/Map location saved \(18\.5204, 73\.8567\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Update map location" }));
    expect(await screen.findByText("Location blocked")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(screen.getByRole("button", { name: "Use my current location" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Country/), { target: { value: "Atlantis" } });
    await waitFor(() => expect(elementBySelector("#addr-state-options")).toBeNull());
  });
});
