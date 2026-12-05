import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { toast } from "react-toastify";
import Oversight from "./Oversight";
import {
  closeClaim,
  closeReport,
  loadAdoptionListings,
  loadAdoptionRequests,
  loadClaims,
  loadLostFoundReports,
  loadSightings,
  removeLostFoundReport,
  removeSighting,
  setAdoptionStatus,
  takeDownAdoptionListing,
} from "../../utils/Functions/Admin/oversightApi";
import { row } from "./PetServices/testing/render";

jest.mock("react-toastify", () => require("./PetServices/testing/mocks").toastMock());
jest.mock("../../utils/Functions/Api/apiClient", () => require("./PetServices/testing/mocks").apiClientMock());
jest.mock("../../utils/Functions/Admin/oversightApi", () => ({
  ...jest.requireActual("../../utils/Functions/Admin/oversightApi"),
  loadLostFoundReports: jest.fn(),
  loadClaims: jest.fn(),
  loadAdoptionRequests: jest.fn(),
  removeLostFoundReport: jest.fn(),
  closeReport: jest.fn(),
  closeClaim: jest.fn(),
  setAdoptionStatus: jest.fn(),
  loadSightings: jest.fn(),
  removeSighting: jest.fn(),
  loadAdoptionListings: jest.fn(),
  takeDownAdoptionListing: jest.fn(),
}));

const SIGHTINGS = [
  { uid: "s1", reportId: "lf1", userName: "fred", notes: "Near the park gate", location: { city: "Pune" }, photoUrl: "https://img.example/s1.jpg", seenAt: 1700000000000 },
  { uid: "s2", notes: "No report link" },
];
const LISTINGS = [
  { uid: "p1", name: "Bruno", breed: "Indie", petType: "Dog", userName: "asha", location: { city: "Mumbai" }, upddt: 1700000000000 },
  { uid: "p2", userName: "gita" },
];

const REPORTS = [
  { uid: "lf1", status: "LOST", name: "Rex", breed: "Beagle", petType: "Dog", location: { city: "Pune" }, userName: "asha", reportedAt: 1700000000000 },
  { uid: "lf2", status: "FOUND", userName: "", crdt: 0 },
];

const tab = (name) => fireEvent.click(screen.getByRole("tab", { name }));
const filter = (name) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  loadLostFoundReports.mockResolvedValue({ rows: REPORTS });
  loadClaims.mockResolvedValue({ rows: [{ _id: "c1", status: "pending", requestedBy: "carl", finderUserId: "dan", message: "That's my dog", foundReportId: "lf2", createdAt: 1700000000000 }, { _id: "c2", status: "REJECTED" }] });
  loadAdoptionRequests.mockResolvedValue({ rows: [{ uid: "a1", status: "ACCEPTED", requestedBy: "erin", petOwner: "asha", petId: "p1", message: "We have a garden" }, { uid: "a2" }] });
  removeLostFoundReport.mockResolvedValue();
  closeReport.mockResolvedValue();
  closeClaim.mockResolvedValue();
  setAdoptionStatus.mockResolvedValue();
  loadSightings.mockResolvedValue({ rows: SIGHTINGS });
  removeSighting.mockResolvedValue();
  loadAdoptionListings.mockResolvedValue({ rows: LISTINGS });
  takeDownAdoptionListing.mockResolvedValue();
  window.confirm = jest.fn(() => true);
});

it("lists Lost & Found reports with a filter for every status", async () => {
  render(<Oversight />);
  expect(await screen.findByText("Rex · Beagle · Dog")).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "Lost & Found reports" })).toHaveAttribute("aria-selected", "true");
  ["All (2)", "LOST (1)", "FOUND (1)", "REUNITED (0)", "RESOLVED (0)"].forEach((n) => expect(screen.getByRole("button", { name: n })).toBeInTheDocument());
  const rex = within(row("Rex · Beagle · Dog"));
  expect(rex.getByText("Pune")).toBeInTheDocument();
  expect(rex.getByRole("link", { name: "Open" })).toHaveAttribute("href", "/lost-found/lf1");
  expect(within(row("FOUND")).getAllByText("—")).toHaveLength(4); // date, pet, city, reporter
  filter("FOUND (1)");
  expect(screen.queryByText("Rex · Beagle · Dog")).toBeNull();
  filter("REUNITED (0)");
  expect(screen.getByText("Nothing here.")).toBeInTheDocument();
});

it("deletes a spam report after confirmation and refreshes in place", async () => {
  let finish;
  removeLostFoundReport.mockReturnValueOnce(new Promise((r) => (finish = r)));
  render(<Oversight />);
  await screen.findByText("Rex · Beagle · Dog");
  window.confirm.mockReturnValueOnce(false);
  fireEvent.click(within(row("Rex")).getByRole("button", { name: "Delete" }));
  expect(window.confirm).toHaveBeenCalledWith("Delete this lost report permanently?");
  expect(removeLostFoundReport).not.toHaveBeenCalled();
  fireEvent.click(within(row("Rex")).getByRole("button", { name: "Delete" }));
  expect(within(row("Rex")).getByRole("button", { name: "Deleting…" })).toBeDisabled();
  finish();
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Report deleted."));
  expect(removeLostFoundReport).toHaveBeenCalledWith("lf1");
  expect(loadLostFoundReports).toHaveBeenCalledTimes(2);
  removeLostFoundReport.mockRejectedValueOnce(new Error("Not allowed"));
  fireEvent.click(within(row("Rex")).getByRole("button", { name: "Delete" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Not allowed"));
});

it("found-pet claims tab: statuses come from the data", async () => {
  render(<Oversight />);
  await screen.findByText("Rex · Beagle · Dog");
  tab("Found-pet claims");
  expect(await screen.findByText("That's my dog")).toBeInTheDocument();
  expect(screen.getByText(/Lists every claim once/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "PENDING (1)" })).toBeInTheDocument();
  expect(within(row("That's my dog")).getByRole("link", { name: "Open" })).toHaveAttribute("href", "/lost-found/lf2");
  filter("PENDING (1)");
  expect(screen.queryByText("REJECTED")).toBeNull();
  filter("All (2)");
  expect(within(row("REJECTED")).getAllByText("—").length).toBeGreaterThan(3);
});

it("adoption tab, including when the route isn't deployed", async () => {
  render(<Oversight />);
  await screen.findByText("Rex · Beagle · Dog");
  tab("Adoption requests");
  expect(await screen.findByText("We have a garden")).toBeInTheDocument();
  expect(within(row("We have a garden")).getByRole("link", { name: "Open" })).toHaveAttribute("href", "/pet/p1");
  expect(screen.getByRole("button", { name: "ACCEPTED (1)" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "— (1)" })).toBeInTheDocument();
  loadAdoptionRequests.mockResolvedValueOnce({ rows: [], unavailable: "The /manageAdoption route isn't on the API gateway yet." });
  tab("Lost & Found reports");
  await screen.findByText("Rex · Beagle · Dog");
  tab("Adoption requests");
  expect(await screen.findByText("The /manageAdoption route isn't on the API gateway yet.")).toBeInTheDocument();
});

it("switching tabs resets the status filter", async () => {
  render(<Oversight />);
  await screen.findByText("Rex · Beagle · Dog");
  filter("LOST (1)");
  tab("Found-pet claims");
  await screen.findByText("That's my dog");
  expect(screen.getByRole("button", { name: "All (2)" })).toHaveAttribute("aria-pressed", "true");
});

it("sightings tab: every sighting, no status filter, links to the report's sighting", async () => {
  render(<Oversight />);
  await screen.findByText("Rex · Beagle · Dog");
  tab("Sightings");
  expect(await screen.findByText("Near the park gate")).toBeInTheDocument();
  expect(screen.getByText("2 in total")).toBeInTheDocument();
  expect(screen.queryByRole("group", { name: "Filter by status" })).toBeNull();
  const s1 = within(row("Near the park gate"));
  expect(s1.getByText("fred")).toBeInTheDocument();
  expect(s1.getByText("Pune")).toBeInTheDocument();
  expect(s1.getByRole("link", { name: "View" })).toHaveAttribute("href", "https://img.example/s1.jpg");
  expect(s1.getByRole("link", { name: "Open" })).toHaveAttribute("href", "/lost-found/lf1/sightings/s1");
  expect(within(row("No report link")).queryByRole("link", { name: "Open" })).toBeNull();
});

it("adoption listings tab: lists adoptable pets with a link to the pet", async () => {
  render(<Oversight />);
  await screen.findByText("Rex · Beagle · Dog");
  tab("Adoption listings");
  expect(await screen.findByText("Bruno · Indie · Dog")).toBeInTheDocument();
  expect(screen.getByText("2 in total")).toBeInTheDocument();
  const bruno = within(row("Bruno · Indie · Dog"));
  expect(bruno.getByText("Mumbai")).toBeInTheDocument();
  expect(bruno.getByRole("link", { name: "Open" })).toHaveAttribute("href", "/pet/p1");
  expect(within(row("gita")).getAllByText("—").length).toBeGreaterThanOrEqual(3); // date, pet, city
});

describe("Trust & Safety actions", () => {
  it("deletes a sighting after confirmation and refreshes the tab", async () => {
    render(<Oversight />);
    await screen.findByText("Rex · Beagle · Dog");
    tab("Sightings");
    await screen.findByText("Near the park gate");
    window.confirm.mockReturnValueOnce(false);
    fireEvent.click(within(row("Near the park gate")).getByRole("button", { name: "Delete" }));
    expect(window.confirm).toHaveBeenCalledWith("Delete this sighting permanently? The report owner no longer sees it.");
    expect(removeSighting).not.toHaveBeenCalled();
    fireEvent.click(within(row("Near the park gate")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Sighting deleted."));
    expect(removeSighting).toHaveBeenCalledWith("s1");
    expect(loadSightings).toHaveBeenCalledTimes(2);
    removeSighting.mockRejectedValueOnce(new Error("We couldn't delete this sighting."));
    fireEvent.click(within(row("No report link")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("We couldn't delete this sighting."));
  });

  it("takes a pet off the adoption list with a required reason", async () => {
    let finish;
    takeDownAdoptionListing.mockReturnValueOnce(new Promise((r) => (finish = r)));
    window.prompt = jest.fn();
    render(<Oversight />);
    await screen.findByText("Rex · Beagle · Dog");
    tab("Adoption listings");
    await screen.findByText("Bruno · Indie · Dog");
    const bruno = () => within(row("Bruno · Indie · Dog")).getByRole("button", { name: "Take down" });

    window.prompt.mockReturnValueOnce(null); // cancelled
    fireEvent.click(bruno());
    expect(window.prompt.mock.calls[0][0]).toMatch(/^Take Bruno off the adoption list\? The pet profile is kept; open requests are closed and the owner sees your reason\./);
    window.prompt.mockReturnValueOnce("   "); // blank
    fireEvent.click(bruno());
    window.prompt.mockReturnValueOnce("x".repeat(501)); // too long
    fireEvent.click(bruno());
    expect(toast.error).toHaveBeenCalledTimes(2);
    expect(toast.error).toHaveBeenLastCalledWith("Enter a reason (up to 500 characters).");
    expect(takeDownAdoptionListing).not.toHaveBeenCalled();

    window.prompt.mockReturnValueOnce("  Fake listing  ");
    fireEvent.click(bruno());
    expect(within(row("Bruno · Indie · Dog")).getByRole("button", { name: "Saving…" })).toBeDisabled();
    expect(within(row("gita")).getByRole("button", { name: "Take down" })).toBeDisabled();
    finish({ closedRequests: 2 });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Removed from the adoption list. 2 open requests closed; the owner was notified."));
    expect(takeDownAdoptionListing).toHaveBeenCalledWith("p1", "Fake listing");
    expect(loadAdoptionListings).toHaveBeenCalledTimes(2);

    takeDownAdoptionListing.mockResolvedValueOnce({ closedRequests: 1 });
    window.prompt.mockReturnValueOnce("Duplicate");
    fireEvent.click(within(row("gita")).getByRole("button", { name: "Take down" }));
    expect(window.prompt).toHaveBeenLastCalledWith(expect.stringMatching(/^Take this pet off the adoption list\?/));
    await waitFor(() => expect(toast.success).toHaveBeenLastCalledWith("Removed from the adoption list. 1 open request closed; the owner was notified."));
    await waitFor(() => expect(loadAdoptionListings).toHaveBeenCalledTimes(3));
  });

  it("closes an open L&F report after confirmation; closed reports offer only Delete", async () => {
    loadLostFoundReports.mockResolvedValue({ rows: [...REPORTS, { uid: "lf3", status: "RESOLVED", name: "Old" }] });
    render(<Oversight />);
    await screen.findByText("Rex · Beagle · Dog");
    expect(within(row("Old")).queryByRole("button", { name: "Close" })).toBeNull();
    window.confirm.mockReturnValueOnce(false);
    fireEvent.click(within(row("Rex")).getByRole("button", { name: "Close" }));
    expect(window.confirm).toHaveBeenCalledWith("Close this lost report? It's marked RESOLVED and leaves the public lists.");
    expect(closeReport).not.toHaveBeenCalled();
    fireEvent.click(within(row("Rex")).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Report closed."));
    expect(closeReport).toHaveBeenCalledWith("lf1");
    expect(loadLostFoundReports).toHaveBeenCalledTimes(2);
  });

  it("closes a claim with a required reason; closed claims show the reason", async () => {
    loadClaims.mockResolvedValue({
      rows: [
        { _id: "c1", status: "PENDING", message: "That's my dog" },
        { _id: "c3", status: "CANCELLED", message: "Scam", cancelReason: "Duplicate claim", cancelledBy: "anil" },
        { _id: "c2", status: "REJECTED", message: "Nope" },
      ],
    });
    render(<Oversight />);
    await screen.findByText("Rex · Beagle · Dog");
    tab("Found-pet claims");
    await screen.findByText("That's my dog");
    expect(screen.getByText("Closed by anil: Duplicate claim")).toBeInTheDocument();
    expect(within(row("Scam")).queryByRole("button", { name: "Close claim" })).toBeNull();
    expect(within(row("Nope")).queryByRole("button", { name: "Close claim" })).toBeNull();

    fireEvent.click(within(row("That's my dog")).getByRole("button", { name: "Close claim" }));
    const form = screen.getByRole("form", { name: "Close claim" });
    const submit = within(form).getByRole("button", { name: "Close claim" });
    expect(submit).toBeDisabled();
    fireEvent.click(within(form).getByRole("button", { name: "Keep open" }));
    expect(screen.queryByRole("form", { name: "Close claim" })).toBeNull();

    fireEvent.click(within(row("That's my dog")).getByRole("button", { name: "Close claim" }));
    const reason = screen.getByLabelText(/Reason for closing/);
    expect(reason).toHaveAttribute("maxLength", "500");
    fireEvent.change(reason, { target: { value: "Fake claim" } });
    expect(screen.getByText("10/500")).toBeInTheDocument();
    closeClaim.mockRejectedValueOnce(new Error("Claim request changed in the meantime. Reload and try again."));
    fireEvent.click(within(screen.getByRole("form", { name: "Close claim" })).getByRole("button", { name: "Close claim" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Claim request changed in the meantime. Reload and try again."));
    expect(screen.getByLabelText(/Reason for closing/)).toHaveValue("Fake claim"); // kept for a retry

    fireEvent.click(within(screen.getByRole("form", { name: "Close claim" })).getByRole("button", { name: "Close claim" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Claim closed. Both parties were notified."));
    expect(closeClaim).toHaveBeenLastCalledWith("c1", "Fake claim");
    expect(screen.queryByRole("form", { name: "Close claim" })).toBeNull();
  });

  it("rejects a pending adoption request and cancels an accepted one", async () => {
    loadAdoptionRequests.mockResolvedValue({
      rows: [
        { uid: "a1", status: "ACCEPTED", message: "We have a garden" },
        { uid: "a3", status: "PENDING", message: "First pet" },
        { uid: "a4", status: "REJECTED", message: "Too late" },
      ],
    });
    render(<Oversight />);
    await screen.findByText("Rex · Beagle · Dog");
    tab("Adoption requests");
    await screen.findByText("We have a garden");
    expect(within(row("Too late")).queryAllByRole("button")).toHaveLength(0);

    window.confirm.mockReturnValueOnce(false);
    fireEvent.click(within(row("First pet")).getByRole("button", { name: "Reject" }));
    expect(setAdoptionStatus).not.toHaveBeenCalled();
    fireEvent.click(within(row("First pet")).getByRole("button", { name: "Reject" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Request rejected."));
    expect(setAdoptionStatus).toHaveBeenCalledWith("a3", "REJECTED");

    fireEvent.click(within(row("We have a garden")).getByRole("button", { name: "Cancel adoption" }));
    expect(window.confirm).toHaveBeenLastCalledWith("Cancel this accepted adoption? Both the adopter and the owner are notified.");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Adoption cancelled."));
    expect(setAdoptionStatus).toHaveBeenLastCalledWith("a1", "WITHDRAWN");
  });
});

it("load failures are reported", async () => {
  loadLostFoundReports.mockRejectedValueOnce(new Error("Forbidden"));
  loadClaims.mockRejectedValueOnce({});
  render(<Oversight />);
  expect(await screen.findByText("Nothing here.")).toBeInTheDocument();
  expect(toast.error).toHaveBeenCalledWith("Forbidden");
  tab("Found-pet claims");
  await waitFor(() => expect(toast.error).toHaveBeenLastCalledWith("We couldn't load this list."));
});
