import React from "react";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { LostFoundDetailsPage } from "./LostFoundDetails";
import { useAuth } from "../../contexts/AuthContext";
import {
  closeLostFoundReport,
  deleteLostFoundReport,
  fetchLostAndFoundById,
  markLostReportReunited,
  updateLostFoundReport,
} from "../../utils/Functions/LostFound/lostAndFoundApi";
import { fetchSightingsForReport } from "../../utils/Functions/LostFound/sightingsApi";
import { uploadPetImageToFirebase } from "../../utils/Functions/Pets/uploadPetImageToFirebase";
import { toast } from "react-toastify";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";
import { StaticMediaBaseUrl } from "../../utils/Constants/Url";

const cdnBase = StaticMediaBaseUrl.endsWith("/") ? StaticMediaBaseUrl : `${StaticMediaBaseUrl}/`;

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("./LostFoundPetPhoto", () => ({ LostFoundPetPhoto: ({ alt }) => <img alt={alt} /> }));
jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn() } }));
jest.mock("../../utils/Functions/LostFound/lostAndFoundApi", () => ({
  closeLostFoundReport: jest.fn(),
  deleteLostFoundReport: jest.fn(),
  fetchLostAndFoundById: jest.fn(),
  markLostReportReunited: jest.fn(),
  updateLostFoundReport: jest.fn(),
}));
jest.mock("../../utils/Functions/LostFound/sightingsApi", () => ({ fetchSightingsForReport: jest.fn() }));
jest.mock("../../utils/Functions/Pets/uploadPetImageToFirebase", () => ({ uploadPetImageToFirebase: jest.fn() }));
// Child dialogs have their own tests; here they are reduced to their callbacks.
jest.mock("./LostFoundMarkReunitedModal", () => ({
  LostFoundMarkReunitedModal: ({ isOpen, onConfirm, onClose }) =>
    isOpen ? (
      <div role="dialog" aria-label="Mark reunited">
        <button onClick={() => onConfirm({ reunionMessage: "Home!", reunionPhotoFile: global.__reunionFile })}>Confirm reunited</button>
        <button onClick={onClose}>Close reunited</button>
      </div>
    ) : null,
}));
jest.mock("./LostFoundEditReportModal", () => ({
  LostFoundEditReportModal: ({ isOpen, onSave, onClose }) =>
    isOpen ? (
      <div role="dialog" aria-label="Edit report">
        <button onClick={() => onSave({ description: "Updated" })}>Save edit</button>
        <button onClick={onClose}>Close edit</button>
      </div>
    ) : null,
}));
jest.mock("./LostFoundMightBeMyPetModal", () => ({
  sessionSentKey: (uid) => `sent:${uid}`,
  LostFoundMightBeMyPetModal: ({ isOpen, onSent, foundReportUid }) =>
    isOpen ? (
      <div role="dialog" aria-label="Might be my pet">
        <span>{foundReportUid}</span>
        <button onClick={onSent}>Send claim</button>
      </div>
    ) : null,
}));
jest.mock("./LostFoundSightingsPanel", () => ({
  LostFoundSightingsPanel: ({ open, sightings }) => (open ? <div role="dialog" aria-label="Sightings">{sightings.length} in panel</div> : null),
}));
jest.mock("../../components/ReportUser/ReportUserButton", () => ({ ReportUserButton: ({ userName }) => <button>Report {userName}</button> }));

const LOST = { uid: "l1", status: "LOST", name: "Bruno", breed: "Labrador", color: "Brown", gender: "male", location: { city: "Pune", zip: "411001" }, description: "Red collar", userName: "owner", contactDetails: "9876543210", phoneContactAllowed: true };
const FOUND = { uid: "f1", status: "FOUND", name: "", userName: "finder" };
const open = (uid = "l1") => renderRoute(<LostFoundDetailsPage />, { url: `/lost-found/${uid}`, path: "/lost-found/:uid" });

beforeEach(() => {
  useAuth.mockReturnValue({ currentUser: { uid: "u1" } });
  fetchLostAndFoundById.mockResolvedValue(LOST);
  fetchSightingsForReport.mockResolvedValue([]);
  window.confirm = jest.fn(() => true);
  sessionStorage.clear();
  delete global.__reunionFile;
});

describe("viewing a report", () => {
  it("shows the report details", async () => {
    open();
    expect(await screen.findByRole("heading", { name: "Lost: Bruno" })).toBeInTheDocument();
    expect(fetchLostAndFoundById).toHaveBeenCalledWith("l1", { signedIn: true });
    ["Labrador", "Brown", "male", "Pune", "411001", "Red collar"].forEach((text) => expect(screen.getByText(text)).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Report owner" })).toBeInTheDocument();
  });

  it("missing and failing reports", async () => {
    fetchLostAndFoundById.mockResolvedValueOnce(null);
    open();
    expect(await screen.findByText("Report not found.")).toBeInTheDocument();
    cleanup();
    fetchLostAndFoundById.mockRejectedValueOnce(new Error("Gateway down"));
    open();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Gateway down"));
    expect(await screen.findByText("Report not found.")).toBeInTheDocument();
  });

  it("titles for found / reunited / closed reports, with the reunion story", async () => {
    fetchLostAndFoundById.mockResolvedValueOnce({ ...LOST, status: "REUNITED", reunionMessage: "Back with us!" });
    open();
    expect(await screen.findByRole("heading", { name: "Reunited: Bruno" })).toBeInTheDocument();
    expect(screen.getByText("Back with us!")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "I Have Seen This Pet" })).toBeNull();
    cleanup();
    fetchLostAndFoundById.mockResolvedValueOnce({ ...LOST, status: "RESOLVED" });
    open();
    expect(await screen.findByRole("heading", { name: "Closed: Bruno" })).toBeInTheDocument();
    cleanup();
    fetchLostAndFoundById.mockResolvedValueOnce(FOUND);
    open("f1");
    expect(await screen.findByRole("heading", { name: "Found: Unknown Pet" })).toBeInTheDocument();
  });

  it("a raw (private) S3 URL in the reunion story photo is rewritten to the CDN, not rendered as-is", async () => {
    fetchLostAndFoundById.mockResolvedValueOnce({
      ...LOST,
      status: "REUNITED",
      reunionMessage: "Back with us!",
      reunionPhoto: "https://s3.ap-south-1.amazonaws.com/milo-s3-bucket-25/l1/reunion.jpg",
    });
    open();
    expect(await screen.findByRole("heading", { name: "Reunited: Bruno" })).toBeInTheDocument();
    const src = screen.getByRole("img", { name: "Reunion" }).getAttribute("src");
    expect(src).not.toContain("s3.ap-south-1.amazonaws.com");
    expect(src).toBe(`${cdnBase}l1/reunion.jpg`);
  });

  it("back and sighting buttons navigate", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "I Have Seen This Pet" }));
    expect(currentLocation()).toBe("/lost-found/l1/sighting");
  });

  it("back", async () => {
    open();
    await screen.findByRole("heading", { name: "Lost: Bruno" });
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(currentLocation()).toBe("/lost-found");
  });
});

describe("sightings", () => {
  it("members see the sightings count and open the panel", async () => {
    fetchSightingsForReport.mockResolvedValue([{ uid: "s1", seenAt: "2026-12-01T10:00:00Z" }, { uid: "s2", seenAt: "2026-12-02T10:00:00Z" }]);
    open();
    fireEvent.click(await screen.findByRole("button", { name: /2 Sightings/ }));
    expect(screen.getByRole("dialog", { name: "Sightings" })).toHaveTextContent("2 in panel");
    expect(fetchSightingsForReport).toHaveBeenCalledWith("l1");
    expect(screen.getByText("Last seen:")).toBeInTheDocument(); // context strip
  });

  it("access errors are quiet; other errors are reported", async () => {
    fetchSightingsForReport.mockRejectedValueOnce(Object.assign(new Error("Forbidden"), { response: { status: 403 } }));
    open();
    expect(await screen.findByRole("button", { name: /0 Sightings/ })).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
    cleanup();
    fetchSightingsForReport.mockRejectedValueOnce(Object.assign(new Error("x"), { response: { status: 500, data: { message: "Sightings down" } } }));
    open();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Sightings down"));
  });

  it("guests don't load sightings", async () => {
    useAuth.mockReturnValue({ currentUser: null });
    open();
    await screen.findByRole("heading", { name: "Lost: Bruno" });
    expect(fetchSightingsForReport).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Sighting/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Report / })).toBeNull();
  });
});

describe("contacting the reporter", () => {
  it("members see shared contact details", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Contact Reporter" }));
    expect(within(screen.getByRole("dialog", { name: "Reporter contact" })).getByText("9876543210")).toBeInTheDocument();
  });

  it("nothing shared → info", async () => {
    fetchLostAndFoundById.mockResolvedValue({ ...LOST, contactDetails: "" });
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Contact Reporter" }));
    expect(toast.info).toHaveBeenCalledWith("This reporter has not shared contact details (or none are visible).");
  });

  it("guests sign in first and come back", async () => {
    useAuth.mockReturnValue({ currentUser: null });
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Contact Reporter" }));
    expect(currentLocation()).toBe("/home?signin=1&next=%2Flost-found%2Fl1");
  });
});

describe("'this might be my pet' on found reports", () => {
  it("members send a claim; the button then shows Request Sent", async () => {
    fetchLostAndFoundById.mockResolvedValue(FOUND);
    open("f1");
    fireEvent.click(await screen.findByRole("button", { name: "🐾 This Might Be My Pet" }));
    const modal = screen.getByRole("dialog", { name: "Might be my pet" });
    expect(within(modal).getByText("f1")).toBeInTheDocument();
    fireEvent.click(within(modal).getByRole("button", { name: "Send claim" }));
    expect(screen.getByRole("button", { name: "Request Sent" })).toBeDisabled();
  });

  it("a claim sent earlier this session is remembered", async () => {
    sessionStorage.setItem("sent:f1", "1");
    fetchLostAndFoundById.mockResolvedValue(FOUND);
    open("f1");
    expect(await screen.findByRole("button", { name: "Request Sent" })).toBeDisabled();
  });

  it("guests are asked to sign in", async () => {
    useAuth.mockReturnValue({ currentUser: null });
    fetchLostAndFoundById.mockResolvedValue(FOUND);
    open("f1");
    fireEvent.click(await screen.findByRole("button", { name: "🐾 This Might Be My Pet" }));
    expect(currentLocation()).toBe("/home?signin=1&next=%2Flost-found%2Ff1");
  });
});

describe("owner actions", () => {
  beforeEach(() => fetchLostAndFoundById.mockResolvedValue({ ...LOST, isMine: true }));

  it("owners don't see contact / report-user; they can edit and delete", async () => {
    open();
    await screen.findByRole("heading", { name: "Lost: Bruno" });
    expect(screen.queryByRole("button", { name: "Contact Reporter" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Report owner/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Close report" })).toBeNull(); // found reports only
    expect(screen.getByText("Last seen:")).toBeInTheDocument();
  });

  it("edit saves, reloads and closes; failures keep the dialog", async () => {
    updateLostFoundReport.mockRejectedValueOnce(new Error("Invalid field")).mockResolvedValueOnce({});
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Edit report" }));
    fireEvent.click(screen.getByRole("button", { name: "Save edit" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Invalid field"));
    expect(screen.getByRole("dialog", { name: "Edit report" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save edit" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Report updated."));
    expect(updateLostFoundReport).toHaveBeenLastCalledWith("l1", { description: "Updated" });
    expect(screen.queryByRole("dialog", { name: "Edit report" })).toBeNull();
    expect(fetchLostAndFoundById).toHaveBeenCalledTimes(2);
  });

  it("delete asks first, then leaves the page; failures are reported", async () => {
    deleteLostFoundReport.mockRejectedValueOnce(new Error("Has open claims")).mockResolvedValueOnce({});
    open();
    await screen.findByRole("heading", { name: "Lost: Bruno" });
    window.confirm.mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole("button", { name: "Delete report" }));
    expect(deleteLostFoundReport).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete report" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Has open claims"));
    fireEvent.click(screen.getByRole("button", { name: "Delete report" }));
    await waitFor(() => expect(currentLocation()).toBe("/lost-found"));
    expect(toast.success).toHaveBeenCalledWith("Report deleted.");
  });

  it("found-report owners can close the report", async () => {
    fetchLostAndFoundById.mockResolvedValue({ ...FOUND, isMine: true });
    closeLostFoundReport.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("Already closed"));
    open("f1");
    await screen.findByRole("heading", { name: "Found: Unknown Pet" });
    expect(screen.queryByRole("button", { name: /Might Be My Pet/ })).toBeNull();
    window.confirm.mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole("button", { name: "Close report" }));
    expect(closeLostFoundReport).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Close report" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Report closed. Thank you for helping!"));
    expect(closeLostFoundReport).toHaveBeenCalledWith("f1");
    fireEvent.click(screen.getByRole("button", { name: "Close report" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Already closed"));
  });

  it("closed reports can't be edited", async () => {
    fetchLostAndFoundById.mockResolvedValue({ ...LOST, isMine: true, status: "REUNITED" });
    open();
    await screen.findByRole("heading", { name: "Reunited: Bruno" });
    expect(screen.queryByRole("button", { name: "Edit report" })).toBeNull();
    expect(screen.getByRole("button", { name: "Delete report" })).toBeInTheDocument();
  });

  it("mark as reunited uploads the photo and shows the updated report", async () => {
    global.__reunionFile = new Blob(["x"]);
    uploadPetImageToFirebase.mockResolvedValue("https://img/reunion.jpg");
    markLostReportReunited.mockResolvedValue({ ...LOST, isMine: true, status: "REUNITED" });
    open();
    fireEvent.click(await screen.findByRole("button", { name: "🎉 Mark as Reunited" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm reunited" }));
    expect(await screen.findByRole("heading", { name: "Reunited: Bruno" })).toBeInTheDocument();
    expect(markLostReportReunited).toHaveBeenCalledWith("l1", { reunionMessage: "Home!", reunionPhoto: "https://img/reunion.jpg" });
    expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/^Wonderful news/));
    expect(screen.queryByRole("dialog", { name: "Mark reunited" })).toBeNull();
  });

  it("reunited without a photo and without a returned row reloads; failures are reported", async () => {
    markLostReportReunited.mockResolvedValueOnce(null).mockRejectedValueOnce(Object.assign(new Error("x"), { response: { data: { message: "Report is closed" } } }));
    open();
    fireEvent.click(await screen.findByRole("button", { name: "🎉 Mark as Reunited" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm reunited" }));
    await waitFor(() => expect(fetchLostAndFoundById).toHaveBeenCalledTimes(2));
    expect(markLostReportReunited).toHaveBeenCalledWith("l1", { reunionMessage: "Home!", reunionPhoto: "" });
    expect(uploadPetImageToFirebase).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "🎉 Mark as Reunited" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm reunited" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Report is closed"));
    fireEvent.click(screen.getByRole("button", { name: "Close reunited" }));
    expect(screen.queryByRole("dialog", { name: "Mark reunited" })).toBeNull();
  });
});
