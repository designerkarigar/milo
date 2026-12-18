import React from "react";
import { fireEvent, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import VetCard from "./VetCard";
import DayCareCard from "../DayCareCard/DayCareCard";
import { useAuth } from "../../contexts/AuthContext";
import { currentLocation, currentLocationState, renderRoute } from "../../testSupport/renderRoute";
import { StaticMediaBaseUrl } from "../../utils/Constants/Url";

const cdnBase = StaticMediaBaseUrl.endsWith("/") ? StaticMediaBaseUrl : `${StaticMediaBaseUrl}/`;
const RAW_S3_URL = "https://s3.ap-south-1.amazonaws.com/milo-s3-bucket-25/u1/private.jpg";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));

describe.each([
  {
    kind: "vet", Card: VetCard, prop: "vet", checkout: "/vet-booking-checkout", unnamed: "Unnamed Vet", nameKey: "name",
    record: { uid: "v1", name: "Dr Rao", clinicName: "Rao Clinic", specializations: "Surgery", yearsOfExperience: 8, consultationFee: 500, location: { city: "Pune" }, verified: true,
      summary: { rating: "4.25", totalReviews: 3 }, services: ["A", "B", "C", "D", "E"], photos: [{ url: "id.jpg", isIdProof: true }, { url: "rao.jpg" }] },
    shows: ["Rao Clinic", "Surgery", "8 years", "₹500", "Pune", "4.3", "(3)", "+2 more"],
    sparse: ["General Vet", "N/A", "0.0", "(0)"],
  },
  {
    kind: "day care", Card: DayCareCard, prop: "creche", checkout: "/booking-checkout", unnamed: "Unnamed Daycare", nameKey: "crecheName",
    record: { uid: "c1", crecheName: "Happy Paws", ownerName: "Asha", pricingPerHour: 200, location: { address: "1 Lane" }, verified: true, summary: { rating: 3, totalReviews: 1 },
      services: ["Boarding"], profilePhoto: "cover.jpg" },
    shows: ["Owner: Asha", "₹200/hr", "1 Lane", "3.0", "(1)", "Boarding"],
    sparse: ["Owner: N/A", "N/A", "0.0", "(0)"],
  },
])("$kind card", ({ Card, prop, checkout, unnamed, nameKey, record, shows, sparse }) => {
  const show = (over = {}, signedIn = true) => {
    useAuth.mockReturnValue({ currentUser: signedIn ? { uid: "u1" } : null });
    const onClick = jest.fn();
    const onLoginRequired = jest.fn();
    renderRoute(<Card {...{ [prop]: { ...record, ...over } }} onClick={onClick} onLoginRequired={onLoginRequired} />, { url: "/list" });
    return { onClick, onLoginRequired };
  };

  it("summarises the listing", () => {
    show();
    expect(screen.getByRole("heading", { name: record[nameKey] })).toBeInTheDocument();
    expect(screen.getByText("✓ Verified")).toBeInTheDocument();
    expect(screen.getByRole("img")).not.toHaveAttribute("src", "id.jpg");
    shows.forEach((text) => expect(screen.getByText(text)).toBeInTheDocument());
  });

  it("a raw (private) S3 URL in profilePhoto/photos is rewritten to the CDN, not rendered as-is", () => {
    show({ profilePhoto: RAW_S3_URL, photos: [{ url: "id.jpg", isIdProof: true }, { url: RAW_S3_URL }] });
    const src = screen.getByRole("img").getAttribute("src");
    expect(src).not.toContain("s3.ap-south-1.amazonaws.com");
    expect(src).toBe(`${cdnBase}u1/private.jpg`);
  });

  it("a sparse listing shows placeholders", () => {
    show({ [nameKey]: "", verified: false, summary: undefined, location: undefined, photos: [], profilePhoto: "", services: [], clinicName: "", specializations: "", yearsOfExperience: 0,
      consultationFee: 0, pricingPerHour: 0, ownerName: "" });
    expect(screen.getByRole("heading", { name: unnamed })).toBeInTheDocument();
    expect(screen.getByText("No Image")).toBeInTheDocument();
    sparse.forEach((text) => expect(screen.getAllByText(text)[0]).toBeInTheDocument());
    expect(screen.queryByText("✓ Verified")).toBeNull();
  });

  it("clicking anywhere on the card opens details", () => {
    const { onClick } = show();
    fireEvent.click(screen.getByText("✓ Verified"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("the title is a real button, so keyboard and screen-reader users can open details (once)", () => {
    const { onClick } = show();
    const title = screen.getByRole("button", { name: record[nameKey] });
    expect(screen.getByRole("heading", { name: record[nameKey] })).toContainElement(title);
    title.focus();
    expect(title).toHaveFocus();
    fireEvent.click(title); // Enter / Space on a <button> fire click
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("a card without a click handler still renders a harmless title button", () => {
    useAuth.mockReturnValue({ currentUser: null });
    renderRoute(<Card {...{ [prop]: record }} />, { url: "/list" });
    fireEvent.click(screen.getByRole("button", { name: record[nameKey] }));
    expect(screen.getByRole("heading", { name: record[nameKey] })).toBeInTheDocument();
  });

  it("Book Now takes members to checkout without opening details", () => {
    const { onClick } = show();
    fireEvent.click(screen.getByRole("button", { name: "Book Now" }));
    expect(onClick).not.toHaveBeenCalled();
    expect(currentLocation()).toBe(checkout);
    expect(currentLocationState()).toEqual({ [prop]: record });
  });

  it("Book Now asks guests to sign in", () => {
    const { onClick, onLoginRequired } = show({}, false);
    fireEvent.click(screen.getByRole("button", { name: "Book Now" }));
    expect(onLoginRequired).toHaveBeenCalledTimes(1);
    expect(onClick).not.toHaveBeenCalled();
    expect(screen.queryByTestId("location")).toBeNull();
  });

  it("guests without a sign-in handler just stay", () => {
    useAuth.mockReturnValue({ currentUser: null });
    renderRoute(<Card {...{ [prop]: record }} onClick={jest.fn()} />, { url: "/list" });
    fireEvent.click(screen.getByRole("button", { name: "Book Now" }));
    expect(screen.queryByTestId("location")).toBeNull();
  });
});
