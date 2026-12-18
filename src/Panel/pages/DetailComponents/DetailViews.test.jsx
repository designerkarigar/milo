// Admin detail views for vets, creches, NGOs and service providers share one workflow: show the record, verify /
// unverify the listing, edit details, accept or reject each photo, save (or cancel), open photos in a preview.
import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { toast } from "react-toastify";
import VetDetailPage from "./VetDetailPage";
import CrecheDetailPage from "./CrecheDetailPage";
import NGODetailPage from "./NGODetailPage";
import ServiceProviderDetailPage from "./ServiceProviderDetailPage";
import { asList, formatHoursSlot, parseList } from "./CommonDetailUtils";
import { updateUserVerification } from "../../../utils/Functions/Users/updateUserVerification";
import { updateVet } from "../../../utils/Functions/Vets/updateVet";
import { updateCreche } from "../../../utils/Functions/creche/updateCreche";
import { updateNGO } from "../../../utils/Functions/ngo/updateNGO";
import { updateService } from "../../../utils/Functions/services/updateService";
import { currentLocation, renderRoute } from "../../../testSupport/renderRoute";
import { containerOf } from "../../../testSupport/dom";
import { StaticMediaBaseUrl } from "../../../utils/Constants/Url";

const cdnBase = StaticMediaBaseUrl.endsWith("/") ? StaticMediaBaseUrl : `${StaticMediaBaseUrl}/`;
const RAW_S3_PROFILE = "https://s3.ap-south-1.amazonaws.com/milo-s3-bucket-25/u1/profile.jpg";
const RAW_S3_GALLERY = "https://s3.ap-south-1.amazonaws.com/milo-s3-bucket-25/u1/gallery1.jpg";
const RAW_S3_GOVT_ID = "https://s3.ap-south-1.amazonaws.com/milo-s3-bucket-25/u1/govtid.jpg";

jest.mock("react-toastify", () => require("../PetServices/testing/mocks").toastMock());
jest.mock("../../../utils/Functions/Users/updateUserVerification", () => ({ updateUserVerification: jest.fn() }));
jest.mock("../../../utils/Functions/Vets/updateVet", () => ({ updateVet: jest.fn() }));
jest.mock("../../../utils/Functions/creche/updateCreche", () => ({ updateCreche: jest.fn() }));
jest.mock("../../../utils/Functions/ngo/updateNGO", () => ({ updateNGO: jest.fn() }));
jest.mock("../../../utils/Functions/services/updateService", () => ({ updateService: jest.fn() }));

const COMMON = {
  uid: "u1",
  userName: "owner@x.org",
  verified: false,
  profilePhoto: "https://cdn/profile.jpg",
  photos: [{ url: "https://cdn/1.jpg", isIdProof: true }, { url: "https://cdn/2.jpg" }],
  location: { address: "1 MG Rd", city: "Pune", state: "MH", zip: "411001", country: "India" },
  timezone: "Asia/Kolkata",
  summary: { totalReviews: 3, rating: 4.5 },
  daysOfOperation: "Mon, Tue",
  availableHours: [{ from: "09:00", to: "17:00" }],
  crdt: 1700000000000,
};

const VIEWS = [
  {
    kind: "vet",
    View: VetDetailPage,
    update: updateVet,
    verifyType: "vets",
    record: { ...COMMON, name: "Dr Rao", clinicName: "Happy Paws", consultationFee: 500, languagesSpoken: "English, Hindi", aboutUS: "Small animal clinic" },
    title: "Dr Rao",
    verified: "Vet verified.",
    saved: "Vet details updated.",
    saveError: "Error updating vet details: ",
    edit: ["Clinic Name", "clinicName", "Paws & Claws"],
    listEdit: ["Languages Spoken (comma separated)", "languagesSpoken", "English, , Tamil", ["English", "Tamil"]],
    listShown: ["English", "Hindi"],
    bookings: ["Manage Vets Bookings", "/dashboard/BookingTable?type=vets&uid=u1"],
    shown: ["Consultation Fee:", "Consultation Fee: ₹500"],
    idProofBadges: 1,
    hasLocationEdit: true,
  },
  {
    kind: "creche",
    View: CrecheDetailPage,
    update: updateCreche,
    verifyType: "creches",
    record: { ...COMMON, crecheName: "Paws Inn", capacity: 12, services: "Boarding, Grooming", aboutUs: "Legacy field name", availableHours: "8am-12pm, 4pm-8pm" },
    title: "Paws Inn",
    verified: "Creche verified.",
    saved: "Creche details updated.",
    saveError: "Error updating creche details: ",
    edit: ["Capacity", "capacity", "20"],
    listShown: ["Boarding", "Grooming", "8am-12pm", "4pm-8pm"],
    bookings: ["Manage Creches Bookings", "/dashboard/BookingTable?type=creches&uid=u1"],
    shown: ["Pricing Per Hour:", "Pricing Per Hour: N/A"],
    idProofBadges: 1,
    hasLocationEdit: true,
  },
  {
    kind: "NGO",
    View: NGODetailPage,
    update: updateNGO,
    verifyType: "ngo",
    record: { ...COMMON, name: "Save Strays", initiatives: "Rescue, Adoption", acceptedPayment: ["UPI"] },
    title: "Save Strays",
    verified: "NGO verified.",
    saved: "NGO details updated.",
    saveError: "Error updating NGO details: ",
    edit: ["Name", "name", "Save All Strays"],
    listEdit: ["Initiatives (comma separated)", "initiatives", "Rescue,Feeding ,", ["Rescue", "Feeding"]],
    listShown: ["Rescue", "Adoption"],
    shown: ["Mobile:", "Mobile: N/A"],
    idProofBadges: 0,
    hasLocationEdit: true,
  },
  {
    kind: "service provider",
    View: ServiceProviderDetailPage,
    update: updateService,
    verifyType: "serviceProviders",
    record: { ...COMMON, businessName: "Groom Bros", ownerName: "Ravi", serviceType: "Dog Walker", specialSkills: "Nail trim, Bath", daysOfOperation: [], availableDays: ["Sat", "Sun"], availableHours: undefined, availableTimeSlots: ["Morning", { note: "no times" }] },
    title: "Groom Bros",
    verified: "Service provider verified.",
    saved: "Service provider details updated.",
    saveError: "Error updating service provider details: ",
    edit: ["Business Name", "businessName", "Groom Brothers"],
    listShown: ["Nail trim", "Bath", "Sat", "Sun", "Morning"],
    shown: ["Service Type:", "Service Type: Dog Walker"],
    idProofBadges: 1,
  },
];

describe.each(VIEWS)("$kind detail", (cfg) => {
  const { View, update, record } = cfg;
  let onChanged;
  const open = (data = record) => renderRoute(<View data={data} onChanged={onChanged} />, { url: "/dashboard/DetailPage", history: ["/dashboard/list"] });
  const click = (name) => fireEvent.click(screen.getByRole("button", { name }));

  beforeEach(() => {
    onChanged = jest.fn().mockResolvedValue();
    updateUserVerification.mockResolvedValue();
    update.mockResolvedValue();
  });

  it("shows the record, list fields stored as text included", () => {
    open();
    expect(screen.getByRole("heading", { name: cfg.title })).toBeInTheDocument();
    cfg.listShown.forEach((item) => expect(screen.getAllByText(item).length).toBeGreaterThan(0));
    expect(screen.queryAllByText("ID Proof")).toHaveLength(cfg.idProofBadges);
    expect(screen.getByRole("img", { name: "Profile" })).toHaveAttribute("src", "https://cdn/profile.jpg");
    expect(screen.getByText("Asia/Kolkata")).toBeInTheDocument();
    expect(containerOf(screen.getByText(cfg.shown[0]), "div")).toHaveTextContent(cfg.shown[1]);
  });

  it("a raw (private) S3 URL in profilePhoto/photos is rewritten to the CDN, not rendered as-is", () => {
    open({ ...record, profilePhoto: RAW_S3_PROFILE, photos: [{ url: RAW_S3_GALLERY }], govtIDImage: RAW_S3_GOVT_ID, govtIDType: "Aadhaar" });
    const profileSrc = screen.getByRole("img", { name: "Profile" }).getAttribute("src");
    expect(profileSrc).not.toContain("s3.ap-south-1.amazonaws.com");
    expect(profileSrc).toBe(`${cdnBase}u1/profile.jpg`);
    const gallerySrc = screen.getByRole("img", { name: "Gallery item 1" }).getAttribute("src");
    expect(gallerySrc).not.toContain("s3.ap-south-1.amazonaws.com");
    expect(gallerySrc).toBe(`${cdnBase}u1/gallery1.jpg`);
    if (cfg.kind === "service provider") {
      const govtIdImg = screen.getByRole("img", { name: "Government ID" });
      expect(govtIdImg.getAttribute("src")).not.toContain("s3.ap-south-1.amazonaws.com");
      expect(govtIdImg).toHaveAttribute("src", `${cdnBase}u1/govtid.jpg`);
    } else {
      expect(screen.queryByRole("img", { name: "Government ID" })).toBeNull();
    }
  });

  it("a sparse record shows placeholders", () => {
    open({ uid: "u2" });
    expect(screen.getByText("Location information not available")).toBeInTheDocument();
    expect(screen.getByText("Summary information not available")).toBeInTheDocument();
    expect(screen.queryByText("Photos Gallery")).toBeNull();
    expect(screen.queryByRole("img", { name: "Profile" })).toBeNull();
  });

  it("verifies and unverifies the listing, then refreshes", async () => {
    const { rerender } = open();
    click("✗ Not Verified");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(cfg.verified));
    expect(updateUserVerification).toHaveBeenCalledWith(cfg.verifyType, "u1", true);
    expect(onChanged).toHaveBeenCalled();
    rerender(<View data={{ ...record, verified: true }} onChanged={onChanged} />);
    click("✓ Verified");
    await waitFor(() => expect(toast.success).toHaveBeenLastCalledWith("Verification removed."));
    expect(updateUserVerification).toHaveBeenLastCalledWith(cfg.verifyType, "u1", false);
  });

  it("verification failures are reported", async () => {
    updateUserVerification.mockRejectedValueOnce(new Error("Forbidden")).mockRejectedValueOnce({});
    open();
    click("✗ Not Verified");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Forbidden"));
    click("✗ Not Verified");
    await waitFor(() => expect(toast.error).toHaveBeenLastCalledWith("We couldn't update verification."));
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("edits details, decides on each photo and saves", async () => {
    let finish;
    update.mockReturnValueOnce(new Promise((r) => (finish = r)));
    open();
    click("Edit Details");
    const [label, key, value] = cfg.edit;
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
    expect(screen.getAllByText("Pending")).toHaveLength(2);
    const [first, second] = screen.getAllByRole("button", { name: "Accept" });
    fireEvent.click(first);
    fireEvent.click(screen.getAllByRole("button", { name: "Reject" })[1]);
    expect(screen.getByText("✓ Accepted")).toBeInTheDocument();
    expect(screen.getByText("✗ Rejected")).toBeInTheDocument();
    expect(second).toBeInTheDocument();
    click("Save Changes");
    expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
    finish();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(cfg.saved));
    const [uid, payload] = update.mock.calls[0];
    expect(uid).toBe("u1");
    expect(payload[key]).toBe(value);
    expect(payload.photos.map((p) => p.verified)).toEqual([true, false]);
    expect(payload).not.toHaveProperty("profilePhoto");
    expect(onChanged).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Edit Details" })).toBeInTheDocument();
  });

  it("a failed save stays in edit mode and says why", async () => {
    update.mockRejectedValue(new Error("Validation failed"));
    open();
    click("Edit Details");
    click("Save Changes");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(`${cfg.saveError}Validation failed`));
    expect(screen.getByRole("button", { name: "Save Changes" })).toBeEnabled();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("cancel throws away edits and photo decisions", () => {
    open();
    click("Edit Details");
    const [label, , value] = cfg.edit;
    const original = screen.getByLabelText(label).value;
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
    fireEvent.click(screen.getAllByRole("button", { name: "Accept" })[0]);
    click("Cancel");
    click("Edit Details");
    expect(screen.getByLabelText(label)).toHaveValue(original);
    expect(screen.getAllByText("Pending")).toHaveLength(2);
    expect(update).not.toHaveBeenCalled();
  });

  it("photos open in a preview; broken images hide themselves", () => {
    open();
    fireEvent.click(screen.getByRole("img", { name: "Gallery item 2" }));
    const preview = within(screen.getByRole("dialog")).getByRole("img", { name: "Preview" });
    expect(preview).toHaveAttribute("src", "https://cdn/2.jpg");
    fireEvent.error(preview);
    expect(preview).toHaveAttribute("src", "https://via.placeholder.com/400?text=Image+Not+Found");
    fireEvent.click(screen.getByAltText("Profile"));
    expect(screen.getByAltText("Preview")).toHaveAttribute("src", "https://cdn/profile.jpg");
    fireEvent.error(screen.getByAltText("Profile"));
    fireEvent.error(screen.getByAltText("Gallery item 1"));
    expect(screen.getByAltText("Profile")).toHaveStyle("display: none");
    expect(screen.getByAltText("Gallery item 1")).toHaveStyle("display: none");
  });

  it("Back returns to the list", () => {
    open();
    click("← Back");
    expect(currentLocation()).toBe("/dashboard/list");
  });

});

// Parts only some views have.
const openView = ({ View, record }) => {
  const onChanged = jest.fn().mockResolvedValue();
  renderRoute(<View data={record} onChanged={onChanged} />, { url: "/dashboard/DetailPage", history: ["/dashboard/list"] });
};
const saveEdits = async ({ update }, label, value) => {
  update.mockResolvedValue();
  fireEvent.click(screen.getByRole("button", { name: "Edit Details" }));
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  await waitFor(() => expect(update).toHaveBeenCalled());
  return update.mock.calls[0][1];
};

it.each(VIEWS.filter((v) => v.listEdit))("$kind: comma-separated list fields save as clean lists", async (cfg) => {
  const [label, key, text, saved] = cfg.listEdit;
  openView(cfg);
  expect((await saveEdits(cfg, label, text))[key]).toEqual(saved);
});

it.each(VIEWS.filter((v) => v.hasLocationEdit))("$kind: location edits keep the other address parts", async (cfg) => {
  openView(cfg);
  expect((await saveEdits(cfg, "City", "Mumbai")).location).toEqual({ ...cfg.record.location, city: "Mumbai" });
});

it.each(VIEWS.filter((v) => v.bookings))("$kind: opens the listing's bookings", (cfg) => {
  openView(cfg);
  fireEvent.click(screen.getByRole("button", { name: cfg.bookings[0] }));
  expect(currentLocation()).toBe(cfg.bookings[1]);
});

describe("list helpers", () => {
  it("asList renders arrays and comma text alike", () => {
    expect(asList(["a", "", null, "b"])).toEqual(["a", "b"]);
    expect(asList(" a, ,b ")).toEqual(["a", "b"]);
    expect(asList(undefined)).toEqual([]);
    expect(asList(5)).toEqual([]);
  });

  it("formatHoursSlot shows text slots, from–to pairs, and a dash for anything else", () => {
    expect(formatHoursSlot("9am-1pm")).toBe("9am-1pm");
    expect(formatHoursSlot({ from: "09:00", to: "17:00" })).toBe("09:00 - 17:00");
    expect(formatHoursSlot({ from: "09:00" })).toBe("—");
    expect(formatHoursSlot(null)).toBe("—");
  });

  it("parseList trims and drops empty entries", () => {
    expect(parseList("English, , Tamil,")).toEqual(["English", "Tamil"]);
    expect(parseList("")).toEqual([]);
    expect(parseList(undefined)).toEqual([]);
  });
});
