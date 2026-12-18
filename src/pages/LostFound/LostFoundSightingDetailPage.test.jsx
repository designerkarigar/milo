import React from "react";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { LostFoundSightingDetailPage } from "./LostFoundSightingDetailPage";
import { useAuth } from "../../contexts/AuthContext";
import { fetchLostAndFoundById } from "../../utils/Functions/LostFound/lostAndFoundApi";
import { fetchSightingsForReport } from "../../utils/Functions/LostFound/sightingsApi";
import { toast } from "react-toastify";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";
import { StaticMediaBaseUrl } from "../../utils/Constants/Url";

const cdnBase = StaticMediaBaseUrl.endsWith("/") ? StaticMediaBaseUrl : `${StaticMediaBaseUrl}/`;

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), success: jest.fn() } }));
jest.mock("../../utils/Functions/LostFound/lostAndFoundApi", () => ({ fetchLostAndFoundById: jest.fn() }));
jest.mock("../../utils/Functions/LostFound/sightingsApi", () => ({ fetchSightingsForReport: jest.fn() }));

const PATH = "/lost-found/:uid/sightings/:sightingUid";
const open = (sightingUid = "s1") => renderRoute(<LostFoundSightingDetailPage />, { url: `/lost-found/r1/sightings/${sightingUid}`, path: PATH });

const sightingRow = (over = {}) => ({
  uid: "s1",
  seenAt: new Date(Date.now() - 2 * 3600000).toISOString(),
  notes: "Running towards the lake",
  location: { address: "Lake Road", lat: 18.5, long: 73.8 },
  userName: "Ravi",
  photoUrl: "https://img/s1.jpg",
  ...over,
});

beforeEach(() => {
  useAuth.mockReturnValue({ currentUser: { uid: "u1" } });
  fetchLostAndFoundById.mockResolvedValue({ uid: "r1", reportId: "rep-1", name: "Bruno", status: "LOST" });
  fetchSightingsForReport.mockResolvedValue([sightingRow()]);
  window.open = jest.fn();
});

it("guests are sent to sign in and nothing is fetched", () => {
  useAuth.mockReturnValue({ currentUser: null });
  open();
  expect(currentLocation()).toMatch(/^\/home\?signin=1/);
  expect(fetchLostAndFoundById).not.toHaveBeenCalled();
});

it("shows the sighting of a lost pet with map and report links", async () => {
  open();
  expect(await screen.findByRole("heading", { name: "Lake Road" })).toBeInTheDocument();
  expect(fetchLostAndFoundById).toHaveBeenCalledWith("r1");
  expect(fetchSightingsForReport).toHaveBeenCalledWith("rep-1");
  expect(screen.getByText("Sighting · Lost: Bruno")).toBeInTheDocument();
  expect(screen.getByText("Witness: Ravi")).toBeInTheDocument();
  expect(screen.getByText("Running towards the lake")).toBeInTheDocument();
  expect(screen.getByRole("img")).toHaveAttribute("src", "https://img/s1.jpg");

  fireEvent.click(screen.getByRole("button", { name: "Open map" }));
  expect(window.open).toHaveBeenCalledWith("https://www.google.com/maps?q=18.5%2C73.8", "_blank");

  fireEvent.click(screen.getByRole("button", { name: "Full report" }));
  expect(currentLocation()).toBe("/lost-found/r1");
});

it("a raw (private) S3 photoUrl is rewritten to the CDN, not rendered as-is", async () => {
  fetchSightingsForReport.mockResolvedValue([
    sightingRow({ photoUrl: "https://s3.ap-south-1.amazonaws.com/milo-s3-bucket-25/s1/photo.jpg" }),
  ]);
  open();
  await screen.findByRole("heading", { name: "Lake Road" });
  const src = screen.getByRole("img").getAttribute("src");
  expect(src).not.toContain("s3.ap-south-1.amazonaws.com");
  expect(src).toBe(`${cdnBase}s1/photo.jpg`);
});

it("toolbar link to the report", async () => {
  open();
  fireEvent.click(await screen.findByRole("button", { name: "Open report" }));
  expect(currentLocation()).toBe("/lost-found/r1");
});

it("found-pet title, minimal sighting matched by uid, witness who opted out", async () => {
  fetchLostAndFoundById.mockResolvedValue({ uid: "r1", name: "", status: "FOUND" });
  fetchSightingsForReport.mockResolvedValue([
    { uid: "other", seenAt: "2026-01-01T00:00:00Z" },
    { uid: "s1", seenAt: "2026-01-01T00:00:00Z", userName: "Ravi", canHelp: false },
  ]);
  open();
  expect(await screen.findByRole("heading", { name: "Location shared" })).toBeInTheDocument();
  expect(screen.getByText("Sighting · Found: Pet")).toBeInTheDocument();
  expect(screen.getByText("Witness: Ravi · prefers not to be contacted")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Open map" })).toBeNull();
  expect(screen.queryByRole("img")).toBeNull();
});

it("unknown sighting and missing report", async () => {
  open("nope");
  expect(await screen.findByText("Sighting not found.")).toBeInTheDocument();
  cleanup();

  fetchLostAndFoundById.mockResolvedValue(null);
  open();
  expect(await screen.findByText("Sighting not found.")).toBeInTheDocument();
  expect(fetchSightingsForReport).toHaveBeenCalledTimes(1); // only from the first render
  expect(screen.queryByRole("button", { name: "Open report" })).toBeNull();
});

it("load errors are reported", async () => {
  fetchSightingsForReport.mockRejectedValue(new Error("Sightings down"));
  open();
  expect(await screen.findByText("Sighting not found.")).toBeInTheDocument();
  expect(toast.error).toHaveBeenCalledWith("Sightings down");
});

it("back goes to the previous page", async () => {
  renderRoute(<LostFoundSightingDetailPage />, { url: "/lost-found/r1/sightings/s1", path: PATH, history: ["/lost-found/r1"] });
  await screen.findByRole("heading", { name: "Lake Road" });
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  await waitFor(() => expect(currentLocation()).toBe("/lost-found/r1"));
});
