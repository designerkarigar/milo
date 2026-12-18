import React from "react";
import { fireEvent, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import VetDetailModal from "./VetDetailModal";
import CrecheDetailModal from "../CrecheDetailModal/CrecheDetailModal";
import { useAuth } from "../../contexts/AuthContext";
import { currentLocation, currentLocationState, renderRoute } from "../../testSupport/renderRoute";
import { containerOf } from "../../testSupport/dom";
import { StaticMediaBaseUrl } from "../../utils/Constants/Url";

const cdnBase = StaticMediaBaseUrl.endsWith("/") ? StaticMediaBaseUrl : `${StaticMediaBaseUrl}/`;
const RAW_S3_URL = "https://s3.ap-south-1.amazonaws.com/milo-s3-bucket-25/u1/private.jpg";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../EntityReviews", () => ({ serviceType, serviceUID }) => <p>{`Reviews for ${serviceType}/${serviceUID}`}</p>);

const vet = {
  uid: "v1", name: "Dr Rao", clinicName: "Rao Clinic", verified: true, consultationFee: 500, specializations: "Surgery", yearsOfExperience: 8, veterinaryLicenseNumber: "LIC-9",
  mobile: "99", email: "rao@x.org", location: { address: "1 Lane", city: "Pune", state: "MH", zip: "411001", country: "India" }, aboutUS: "Caring vets",
  languagesSpoken: ["Hindi", "Marathi"], services: ["Vaccination"], daysOfOperation: ["Monday"], availableHours: [{ from: "09:00 AM", to: "05:00 PM" }],
  summary: { rating: "4.25", totalRatings: 12, totalReviews: 3 },
  photos: [{ url: "id.jpg", isIdProof: true }, { url: "a.jpg" }, { url: "b.jpg" }],
};
const creche = {
  uid: "c1", crecheName: "Happy Paws", verified: true, pricingPerHour: 200, ownerName: "Asha", mobile: "98", email: "hp@x.org", location: { city: "Pune" }, aboutUs: "Big garden",
  services: ["Boarding"], daysOfOperation: ["Sunday"], availableHours: [{ from: "08:00 AM", to: "08:00 PM" }], capacity: 12, separateAreaForDogs: "Yes", liveCameraAcess: "No",
  summary: { rating: 3, totalRatings: 4, totalReviews: 1 }, profilePhoto: "cover.jpg", photos: [{ url: "x.jpg" }, { url: "y.jpg" }],
};

describe.each([
  {
    kind: "vet", Modal: VetDetailModal, prop: "vet", record: vet, name: "Dr Rao", fallbackName: "Vet Details", serviceType: "vets", checkout: "/vet-booking-checkout",
    details: ["Rao Clinic", "4.3", "(12 ratings, 3 reviews)", "₹500", "Surgery", "8 years", "LIC-9", "99", "rao@x.org", "1 Lane", "411001", "India", "Caring vets", "Marathi", "Vaccination", "Monday", "09:00 AM"],
    cover: "a.jpg",
  },
  {
    kind: "day care", Modal: CrecheDetailModal, prop: "creche", record: creche, name: "Happy Paws", fallbackName: "Daycare Details", serviceType: "creches", checkout: "/booking-checkout",
    details: ["3.0", "(4 ratings, 1 reviews)", "₹200/hr", "Asha", "98", "hp@x.org", "Big garden", "Boarding", "Sunday", "08:00 AM", "12 pets", "Yes", "No"],
    cover: "cover.jpg",
  },
])("$kind details", ({ Modal, prop, record, name, fallbackName, serviceType, checkout, details, cover }) => {
  const show = (over = {}, { isOpen = true, signedIn = true } = {}) => {
    useAuth.mockReturnValue({ currentUser: signedIn ? { uid: "u1" } : null });
    const onClose = jest.fn();
    const onLoginRequired = jest.fn();
    renderRoute(<Modal {...{ [prop]: over === null ? null : { ...record, ...over } }} isOpen={isOpen} onClose={onClose} onLoginRequired={onLoginRequired} />, { url: "/directory" });
    return { onClose, onLoginRequired };
  };
  const dialog = () => within(screen.getByRole("dialog", { name }));

  it("shows everything about the listing, without ID proofs", () => {
    show();
    expect(dialog().getByText("✓ Verified")).toBeInTheDocument();
    details.forEach((text) => expect(dialog().getAllByText(text)[0]).toBeInTheDocument());
    // Photo fields are stored as bare object keys or raw S3 URLs; the modal must resolve them through the
    // CDN (resolveS3UrlForDisplay), never render them as-is — a raw S3 URL 404s/ORB-blocks on a private bucket.
    expect(dialog().getByAltText(name)).toHaveAttribute("src", `${cdnBase}${cover}`);
    expect(dialog().getByRole("heading", { name: "Photos" })).toBeInTheDocument();
    expect(dialog().queryByAltText(/id\.jpg/)).toBeNull();
    expect(dialog().getAllByRole("img").map((i) => i.getAttribute("src"))).not.toContain("id.jpg");
    expect(dialog().getByText(`Reviews for ${serviceType}/${record.uid}`)).toBeInTheDocument();
  });

  it("a raw (private) S3 URL in profilePhoto/photos is rewritten to the CDN, not rendered as-is", () => {
    show({ profilePhoto: RAW_S3_URL, photos: [{ url: "id.jpg", isIdProof: true }, { url: RAW_S3_URL }] });
    const images = dialog().getAllByRole("img").map((i) => i.getAttribute("src"));
    expect(images.every((src) => !src.includes("s3.ap-south-1.amazonaws.com"))).toBe(true);
    expect(images).toContain(`${cdnBase}u1/private.jpg`);
  });

  it("a sparse listing shows N/A and skips empty sections", () => {
    show({ [prop === "vet" ? "name" : "crecheName"]: "", verified: false, summary: undefined, location: undefined, photos: [{ url: "id.jpg", isIdProof: true }], profilePhoto: "",
      clinicName: "", consultationFee: 0, pricingPerHour: 0, specializations: "", yearsOfExperience: 0, veterinaryLicenseNumber: "", mobile: "", email: "", aboutUS: "", aboutUs: "",
      languagesSpoken: [], services: [], daysOfOperation: [], availableHours: [], capacity: 0, separateAreaForDogs: "", liveCameraAcess: "", uid: "" });
    const d = within(screen.getByRole("dialog", { name: fallbackName }));
    expect(d.getByText("0.0")).toBeInTheDocument();
    expect(d.getAllByText("N/A").length).toBeGreaterThan(5);
    expect(d.queryByRole("img")).toBeNull();
    ["Photos", "Services Offered", "Days of Operation", "Available Hours", "Capacity"].forEach((h) => expect(d.queryByRole("heading", { name: h })).toBeNull());
    expect(d.queryByText("0")).toBeNull(); // no stray zero from an empty capacity
    expect(d.queryByText(/^Reviews for/)).toBeNull();
  });

  it("members go to checkout with the listing", () => {
    const { onClose } = show();
    fireEvent.click(dialog().getByRole("button", { name: "Book Now" }));
    expect(onClose).toHaveBeenCalled();
    expect(currentLocation()).toBe(checkout);
    expect(currentLocationState()).toEqual({ [prop]: record });
  });

  it("guests are asked to sign in instead", () => {
    const { onClose, onLoginRequired } = show({}, { signedIn: false });
    fireEvent.click(dialog().getByRole("button", { name: "Book Now" }));
    expect(onLoginRequired).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes with ×, the backdrop or Escape — not by clicking inside", () => {
    const { onClose } = show();
    fireEvent.click(dialog().getByRole("heading", { name }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(dialog().getByRole("button", { name: "Close" }));
    fireEvent.click(containerOf(screen.getByRole("dialog"), ".modal-overlay"));
    fireEvent.keyDown(window, { key: "Enter" });
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("renders nothing when closed, and ignores Escape", () => {
    const { onClose } = show({}, { isOpen: false });
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("renders nothing without a listing", () => {
    show(null);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
