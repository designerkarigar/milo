import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { toast } from "react-toastify";
import PlaceDetailPage from "./PlaceDetailPage";
import { updatePlace } from "../../../utils/Functions/places/updatePlace";
import { currentLocation, renderRoute } from "../../../testSupport/renderRoute";
import { containerOf } from "../../../testSupport/dom";

jest.mock("react-toastify", () => require("../PetServices/testing/mocks").toastMock());
jest.mock("../../../utils/Functions/places/updatePlace", () => ({ updatePlace: jest.fn() }));
jest.mock("../../../utils/Functions/Others/resolveS3Url", () => ({ resolveS3UrlForDisplay: (u) => `https://cdn.example/${u}` }));

const PLACE = {
  uid: "pl1",
  name: "Paw Cafe",
  placeType: "CAFE",
  category: "Coffee",
  description: "Dogs welcome inside",
  status: "PENDING_REVIEW",
  source: "USER",
  submittedBy: "asha",
  petPolicy: "LEASHED_ONLY",
  petAmenities: ["WATER_BOWLS", "PET_MENU"],
  petSizeLimit: "up to 20kg",
  priceLevel: 2,
  website: "https://pawcafe.example",
  openingHours: ["Mon-Fri 9-6", "Sat 10-4"],
  contact: { phone: "98000", email: "hi@pawcafe.example" },
  location: { address: "1 MG Rd", city: "Pune", state: "MH", zip: "411001", country: "India", latitude: 18.5, longitude: 73.8 },
  attributes: { outdoorSeating: true, hours: { open: 9 } },
  photos: [{ url: "a.jpg", isProfile: true, caption: "front" }, { url: "b.jpg" }],
  summary: { totalReviews: 4, rating: 4.5 },
  googlePlaceId: "gp-1",
  createdAt: 1700000000000,
};

let onChanged;
const open = (data = PLACE) => renderRoute(<PlaceDetailPage data={data} onChanged={onChanged} />, { url: "/dashboard/DetailPage", history: ["/dashboard/all-places"] });
const click = (name) => fireEvent.click(screen.getByRole("button", { name }));
const change = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const row = (label) => containerOf(screen.getByText(`${label}:`), "div").textContent;
const saved = async () => {
  click("Save Changes");
  await waitFor(() => expect(updatePlace).toHaveBeenCalled());
  return updatePlace.mock.calls[0][1];
};

beforeEach(() => {
  onChanged = jest.fn().mockResolvedValue();
  updatePlace.mockResolvedValue();
  window.confirm = jest.fn(() => true);
});

describe("viewing a place", () => {
  it("shows the venue, its pet policy, hours, location and photos", () => {
    open();
    expect(screen.getByRole("heading", { name: "Paw Cafe" })).toBeInTheDocument();
    expect(screen.getAllByText("Pending Review")).toHaveLength(2); // badge + status row
    expect(row("Place Type")).toBe("Place Type: Cafe");
    expect(row("Price Level")).toBe("Price Level: ₹₹");
    expect(row("Pet Policy")).toBe("Pet Policy: Leashed Only");
    expect(row("Pet Friendly")).toBe("Pet Friendly: Yes");
    expect(screen.getByText("Water Bowls")).toBeInTheDocument();
    expect(screen.getByText("Mon-Fri 9-6 Sat 10-4", { normalizer: (t) => t.replace(/\s+/g, " ").trim() })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "https://pawcafe.example" })).toHaveAttribute("rel", "noreferrer");
    expect(screen.getByRole("link", { name: "Open in Google Maps" })).toHaveAttribute("href", "https://www.google.com/maps?q=18.5,73.8");
    expect(screen.getByText('hours: {"open":9}')).toBeInTheDocument();
    expect(screen.getByText("outdoorSeating: true")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Profile" })).toHaveAttribute("src", "https://cdn.example/a.jpg");
    expect(screen.getByText("Profile Photo", { selector: ".badge" })).toBeInTheDocument();
    expect(row("Google Place ID")).toBe("Google Place ID: gp-1");
    expect(screen.queryByText("Start Date:")).toBeNull();
  });

  it("a sparse record shows defaults", () => {
    open({ uid: "pl2", petFriendly: false, openingHours: { mon: "9-5" }, startDate: 1767225600000 });
    expect(screen.getByRole("heading", { name: "Place Details" })).toBeInTheDocument();
    expect(row("Pet Friendly")).toBe("Pet Friendly: No");
    expect(row("Price Level")).toBe("Price Level: N/A");
    expect(screen.getAllByText(/^\s*None$/)).toHaveLength(2); // no amenities, no attributes
    expect(screen.getByText(/"mon": "9-5"/)).toBeInTheDocument();
    expect(row("Start Date")).toBe("Start Date: 1767225600000");
    expect(row("End Date")).toBe("End Date: N/A");
    expect(screen.getByText("Location information not available")).toBeInTheDocument();
    expect(screen.getByText("Summary information not available")).toBeInTheDocument();
    expect(screen.queryByText("Photos Gallery")).toBeNull();
  });

  it("photos open in a preview; broken images hide", () => {
    open();
    fireEvent.click(screen.getByRole("img", { name: "Gallery item 2" }));
    expect(within(screen.getByRole("dialog")).getByRole("img", { name: "Preview" })).toHaveAttribute("src", "https://cdn.example/b.jpg");
    fireEvent.click(screen.getByAltText("Profile"));
    expect(screen.getByAltText("Preview")).toHaveAttribute("src", "https://cdn.example/a.jpg");
    fireEvent.error(screen.getByAltText("Profile"));
    fireEvent.error(screen.getByAltText("Gallery item 2"));
    expect(screen.getByAltText("Profile")).toHaveStyle("display: none");
    expect(screen.getByAltText("Gallery item 2")).toHaveStyle("display: none");
  });

  it("Back returns to the list", () => {
    open();
    click("← Back");
    expect(currentLocation()).toBe("/dashboard/all-places");
  });
});

describe("publishing", () => {
  it("verifying publishes after confirmation; unverifying sends it back to review", async () => {
    const { rerender } = open();
    window.confirm.mockReturnValueOnce(false);
    click("✗ Not Verified");
    expect(window.confirm).toHaveBeenCalledWith("Verify and publish this place?");
    expect(updatePlace).not.toHaveBeenCalled();
    click("✗ Not Verified");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Place verified and published."));
    expect(updatePlace).toHaveBeenCalledWith("pl1", { status: "PUBLISHED" });
    expect(onChanged).toHaveBeenCalled();
    rerender(<PlaceDetailPage data={{ ...PLACE, status: "PUBLISHED" }} onChanged={onChanged} />);
    click("✓ Verified");
    expect(window.confirm).toHaveBeenLastCalledWith("Unverify this place? It will move back to Pending Review.");
    await waitFor(() => expect(toast.success).toHaveBeenLastCalledWith("Place moved back to Pending Review."));
    expect(updatePlace).toHaveBeenLastCalledWith("pl1", { status: "PENDING_REVIEW" });
  });

  it("failures are reported", async () => {
    updatePlace.mockRejectedValueOnce(new Error("Forbidden")).mockRejectedValueOnce({});
    open();
    click("✗ Not Verified");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Forbidden"));
    click("✗ Not Verified");
    await waitFor(() => expect(toast.error).toHaveBeenLastCalledWith("We couldn't update this place."));
  });
});

describe("editing", () => {
  it("every field is labelled and starts from the record", () => {
    open();
    click("Edit Details");
    expect(screen.getByLabelText("Name *")).toHaveValue("Paw Cafe");
    expect(screen.getByLabelText("Place Type *")).toHaveValue("CAFE");
    expect(screen.getByLabelText("Price Level")).toHaveValue("2");
    expect(screen.getByLabelText("Opening Hours")).toHaveValue("Mon-Fri 9-6\nSat 10-4");
    expect(screen.getByLabelText("City")).toHaveValue("Pune");
    expect(screen.getByLabelText("Zip Code")).toHaveValue("411001");
    expect(screen.getByLabelText("Latitude")).toHaveValue(18.5);
    expect(screen.getByLabelText("Attributes (JSON)")).toHaveValue(JSON.stringify(PLACE.attributes, null, 2));
    expect(within(screen.getByRole("group", { name: "Pet Amenities" })).getByLabelText("Water Bowls")).toBeChecked();
    expect(screen.queryByLabelText("Start Date")).toBeNull();
  });

  it("saves the edited place in its stored shape", async () => {
    let finish;
    updatePlace.mockReturnValueOnce(new Promise((r) => (finish = r)));
    open();
    click("Edit Details");
    change("Name *", "  Paw Cafe & Bar  ");
    change("Price Level", "3");
    change("Status", "PUBLISHED");
    change("Pet Policy", "WELCOME");
    fireEvent.click(screen.getByLabelText("Pet Friendly"));
    fireEvent.click(screen.getByLabelText("Water Bowls"));
    fireEvent.click(screen.getByLabelText("Play Area"));
    change("Phone", "99000");
    change("Opening Hours", "Daily 8-8\n\n Sun closed ");
    change("City", "Mumbai");
    change("Longitude", "72.9");
    change("Attributes (JSON)", '{ "wifi": true }');
    click("Save Changes");
    expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
    finish();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Place details updated."));
    const [uid, payload] = updatePlace.mock.calls[0];
    expect(uid).toBe("pl1");
    expect(payload).toEqual({
      name: "Paw Cafe & Bar",
      placeType: "CAFE",
      category: "Coffee",
      description: "Dogs welcome inside",
      status: "PUBLISHED",
      source: "USER",
      petFriendly: false,
      petPolicy: "WELCOME",
      petAmenities: ["PET_MENU", "PLAY_AREA"],
      petSizeLimit: "up to 20kg",
      priceLevel: 3,
      website: "https://pawcafe.example",
      openingHours: ["Daily 8-8", "Sun closed"],
      contact: { phone: "99000", email: "hi@pawcafe.example" },
      location: { address: "1 MG Rd", city: "Mumbai", state: "MH", zip: "411001", country: "India", lat: 18.5, long: 72.9 },
      attributes: { wifi: true },
    });
    expect(onChanged).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Edit Details" })).toBeInTheDocument();
  });

  it("photo changes (new profile photo, removals) are only sent when made", async () => {
    open();
    click("Edit Details");
    expect(screen.getAllByRole("button", { name: "Make Profile" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Make Profile" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]);
    expect((await saved()).photos).toEqual([{ url: "b.jpg", isProfile: true }]);
  });

  it("changing the profile photo keeps each photo's other stored fields", async () => {
    open();
    click("Edit Details");
    fireEvent.click(screen.getByRole("button", { name: "Make Profile" }));
    expect((await saved()).photos).toEqual([
      { url: "a.jpg", isProfile: false, caption: "front" },
      { url: "b.jpg", isProfile: true },
    ]);
  });

  it("without photo changes the photos aren't sent", async () => {
    open();
    click("Edit Details");
    expect(await saved()).not.toHaveProperty("photos");
  });

  it("event dates appear for events and keep an epoch as a number", async () => {
    open({ ...PLACE, placeType: "EVENT", startDate: 1767225600000, openingHours: { mon: "9-5" }, attributes: undefined, priceLevel: undefined, source: undefined, petPolicy: undefined });
    click("Edit Details");
    change("Start Date", "1767312000000");
    change("End Date", "2026-12-31");
    change("Opening Hours", '{ "tue": "10-4" }');
    const payload = await saved();
    expect(payload.startDate).toBe(1767312000000);
    expect(payload.endDate).toBe("2026-12-31");
    expect(payload.openingHours).toEqual({ tue: "10-4" });
    expect(payload.attributes).toEqual({});
    expect(payload).not.toHaveProperty("priceLevel");
    expect(payload).not.toHaveProperty("source");
    expect(payload).not.toHaveProperty("petPolicy");
  });

  it("text opening hours stay text and blank coordinates are dropped", async () => {
    open({ ...PLACE, openingHours: "9am-11pm", location: { city: "Goa" } });
    click("Edit Details");
    change("Opening Hours", "10am-10pm");
    const payload = await saved();
    expect(payload.openingHours).toBe("10am-10pm");
    expect(payload.location).toEqual({ city: "Goa" });
  });

  it("validates required fields and JSON before saving", () => {
    open({ ...PLACE, openingHours: { mon: "9-5" } });
    click("Edit Details");
    change("Name *", "  ");
    click("Save Changes");
    expect(toast.error).toHaveBeenCalledWith("Name and Place Type are required.");
    change("Name *", "Paw Cafe");
    change("Place Type *", "");
    click("Save Changes");
    expect(toast.error).toHaveBeenCalledTimes(2);
    change("Place Type *", "PARK");
    change("Attributes (JSON)", "{ nope");
    click("Save Changes");
    expect(toast.error).toHaveBeenLastCalledWith(expect.stringMatching(/^Attributes \/ Opening Hours must be valid JSON: /));
    change("Attributes (JSON)", "");
    change("Opening Hours", "not json");
    click("Save Changes");
    expect(toast.error).toHaveBeenCalledTimes(4);
    expect(updatePlace).not.toHaveBeenCalled();
  });

  it("a failed save stays in edit mode", async () => {
    updatePlace.mockRejectedValue(new Error("Validation failed"));
    open();
    click("Edit Details");
    click("Save Changes");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Error updating place details: Validation failed"));
    expect(screen.getByRole("button", { name: "Save Changes" })).toBeEnabled();
  });

  it("cancel discards edits and photo changes", () => {
    open();
    click("Edit Details");
    change("Name *", "Changed");
    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]);
    click("Cancel");
    click("Edit Details");
    expect(screen.getByLabelText("Name *")).toHaveValue("Paw Cafe");
    expect(screen.getAllByRole("button", { name: "Remove" })).toHaveLength(2);
  });
});
