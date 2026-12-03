import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import RegistrationDetail from "../RegistrationDetail";
import * as api from "../../../../utils/Functions/PetServices/petServicesApi";
import { toast } from "react-toastify";
import { DOCUMENT_TYPES, SESSIONS, doc, registration } from "../testing/fixtures";
import { dialog, renderPage } from "../testing/render";

jest.mock("../../../../utils/Functions/Api/apiClient", () => require("../testing/mocks").apiClientMock());
jest.mock("../../../../utils/Functions/PetServices/petServicesApi", () => require("../testing/mocks").petServicesApiMock());
jest.mock("react-toastify", () => require("../testing/mocks").toastMock());

const open = (session, uid = "reg-1") =>
  renderPage(<RegistrationDetail />, { session, url: `/dashboard/pet-services/registration?uid=${uid}`, path: "/dashboard/pet-services/registration" });
const confirmIn = (name) => within(dialog()).getByRole("button", { name });
const DECISION_BUTTONS = ["Verify certificate", "Reject certificate", "Revoke verification"];

beforeEach(() => {
  api.listDocumentTypes.mockResolvedValue(DOCUMENT_TYPES);
  api.reviewPetRegistration.mockResolvedValue({});
});

describe("RegistrationDetail: what is shown", () => {
  it("loads by uid and shows the certificate, documents and history", async () => {
    api.getPetRegistration.mockResolvedValue({ record: registration({ source: "VIA_APPOINTMENT", appointmentId: "bk-9", expiryDate: "2030-01-01", decisionReason: "earlier note" }), canOpenDocuments: false });
    open(SESSIONS.agent);
    expect(await screen.findByText(/Registration certificate · Bruno/)).toBeInTheDocument();
    expect(api.getPetRegistration).toHaveBeenCalledWith("reg-1");
    expect(screen.getByText("Through an appointment (bk-9)")).toBeInTheDocument();
    expect(screen.getByText("NDA-123")).toBeInTheDocument();
    expect(screen.getByText("2030-01-01")).toBeInTheDocument();
    expect(screen.getByText("Last decision: earlier note")).toBeInTheDocument();
    expect(await screen.findByText("Registration certificate", { selector: "td div" })).toBeInTheDocument();
    expect(screen.getByText("History")).toBeInTheDocument();
  });

  it("self-obtained without expiry", async () => {
    api.getPetRegistration.mockResolvedValue({ record: registration(), canOpenDocuments: true });
    open(SESSIONS.agent);
    expect(await screen.findByText("Obtained by the owner")).toBeInTheDocument();
    expect(screen.getByText("No expiry")).toBeInTheDocument();
  });

  it("an unknown or forbidden uid shows the backend message and a way back", async () => {
    api.getPetRegistration.mockRejectedValue(new Error("Registration not found."));
    open(SESSIONS.agent, "nope");
    expect(await screen.findByText("Registration not found.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the queue" })).toHaveAttribute("href", "/dashboard/pet-services/queue");
  });

  it("duplicate-number warning", async () => {
    api.getPetRegistration.mockResolvedValue({ record: registration({ flags: ["DUPLICATE_REGISTRATION_NUMBER"] }), canOpenDocuments: false });
    open(SESSIONS.agent);
    expect(await screen.findByText(/same number/)).toBeInTheDocument();
  });
});

describe("RegistrationDetail: who may decide", () => {
  it.each([
    ["unclaimed, agent", registration(), SESSIONS.agent, []],
    ["claimed by me", registration({ assignedTo: "agent-1" }), SESSIONS.agent, ["Verify certificate", "Reject certificate"]],
    ["claimed by someone else", registration({ assignedTo: "agent-2" }), SESSIONS.agent, []],
    ["admin, unclaimed", registration(), SESSIONS.admin, ["Verify certificate", "Reject certificate"]],
    ["verified, agent", registration({ status: "VERIFIED", assignedTo: "agent-1" }), SESSIONS.agent, []],
    ["verified, admin", registration({ status: "VERIFIED" }), SESSIONS.admin, ["Revoke verification"]],
    ["rejected (owner resubmits)", registration({ status: "REJECTED" }), SESSIONS.admin, []],
    ["revoked", registration({ status: "REVOKED" }), SESSIONS.admin, []],
  ])("%s", async (name, record, session, buttons) => {
    api.getPetRegistration.mockResolvedValue({ record, canOpenDocuments: true });
    open(session);
    const bar = await screen.findByRole("toolbar", { name: "Certificate actions" });
    expect(DECISION_BUTTONS.filter((label) => within(bar).queryByRole("button", { name: label }))).toEqual(buttons);
    // Document decisions only while the holder can verify.
    expect(screen.queryAllByRole("button", { name: "Accept" })).toHaveLength(buttons.includes("Verify certificate") ? 1 : 0);
  });
});

describe("RegistrationDetail: decisions", () => {
  it("verify: no reason needed, accepted documents sent, page reloads", async () => {
    api.getPetRegistration.mockResolvedValue({ record: registration({ assignedTo: "agent-1" }), canOpenDocuments: true });
    open(SESSIONS.agent);
    await screen.findByText(/Registration certificate · Bruno/);
    fireEvent.click(screen.getByRole("button", { name: "Accept" }));
    fireEvent.click(screen.getByRole("button", { name: "Verify certificate" }));
    fireEvent.change(within(dialog()).getByLabelText(/Internal note/), { target: { value: "matched the original" } });
    fireEvent.click(confirmIn("Verify certificate"));
    await waitFor(() =>
      expect(api.reviewPetRegistration).toHaveBeenCalledWith("reg-1", {
        status: "VERIFIED",
        reason: "",
        note: "matched the original",
        documentReviews: [{ storagePath: "pet-docs/u1/cert.pdf", reviewStatus: "ACCEPTED" }],
      })
    );
    expect(toast.success).toHaveBeenCalledWith("Certificate verified.");
    await waitFor(() => expect(api.getPetRegistration).toHaveBeenCalledTimes(2));
  });

  it("reject: reason required; a rejected document needs its own reason", async () => {
    api.getPetRegistration.mockResolvedValue({ record: registration({ assignedTo: "agent-1", documents: [doc("MUNICIPAL_REGISTRATION_CERTIFICATE", "pet-docs/u1/cert.pdf"), doc("OWNER_AADHAAR", "pet-docs/u1/id.pdf")] }), canOpenDocuments: true });
    open(SESSIONS.agent);
    await screen.findByText(/Registration certificate · Bruno/);
    fireEvent.click(screen.getAllByRole("button", { name: "Reject" })[0]);
    fireEvent.click(screen.getByRole("button", { name: "Reject certificate" }));
    fireEvent.change(within(dialog()).getByLabelText(/Reason \(shown to the owner/), { target: { value: "Unreadable" } });
    fireEvent.click(confirmIn("Reject certificate"));
    expect(await within(dialog()).findByText(/Give a reason for every rejected document/)).toBeInTheDocument();
    expect(api.reviewPetRegistration).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Rejection reason for MUNICIPAL_REGISTRATION_CERTIFICATE/), { target: { value: "blurry" } });
    fireEvent.click(confirmIn("Reject certificate"));
    await waitFor(() =>
      expect(api.reviewPetRegistration).toHaveBeenCalledWith("reg-1", {
        status: "REJECTED",
        reason: "Unreadable",
        note: "",
        documentReviews: [{ storagePath: "pet-docs/u1/cert.pdf", reviewStatus: "REJECTED", rejectionReason: "blurry" }],
      })
    );
    expect(toast.success).toHaveBeenCalledWith("Certificate rejected.");
  });

  it("revoke (admin): reason required", async () => {
    api.getPetRegistration.mockResolvedValue({ record: registration({ status: "VERIFIED" }), canOpenDocuments: true });
    open(SESSIONS.admin);
    fireEvent.click(await screen.findByRole("button", { name: "Revoke verification" }));
    fireEvent.click(confirmIn("Revoke verification"));
    expect(await within(dialog()).findByText(/A reason is required/)).toBeInTheDocument();
    fireEvent.change(within(dialog()).getByLabelText(/Reason \(shown to the owner/), { target: { value: "Forged" } });
    fireEvent.click(confirmIn("Revoke verification"));
    await waitFor(() => expect(api.reviewPetRegistration).toHaveBeenCalledWith("reg-1", { status: "REVOKED", reason: "Forged", note: "", documentReviews: [] }));
    expect(toast.success).toHaveBeenCalledWith("Verification revoked.");
  });

  it("a backend refusal stays in the dialog (e.g. the item was released meanwhile)", async () => {
    api.getPetRegistration.mockResolvedValue({ record: registration({ assignedTo: "agent-1" }), canOpenDocuments: true });
    api.reviewPetRegistration.mockRejectedValue(new Error("Claim this registration from the queue before reviewing it."));
    open(SESSIONS.agent);
    fireEvent.click(await screen.findByRole("button", { name: "Verify certificate" }));
    fireEvent.click(confirmIn("Verify certificate"));
    expect(await within(dialog()).findByText(/Claim this registration/)).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("claiming from the page reloads it so documents open", async () => {
    api.getPetRegistration
      .mockResolvedValueOnce({ record: registration(), canOpenDocuments: false })
      .mockResolvedValue({ record: registration({ assignedTo: "agent-1" }), canOpenDocuments: true });
    api.claimWorkItem.mockResolvedValue({});
    open(SESSIONS.agent);
    await screen.findByText(/Not claimed yet/);
    expect(screen.getByRole("button", { name: "Open" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Claim" }));
    expect(await screen.findByText("You are working on this item.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open" })).not.toBeDisabled();
    expect(screen.getByRole("button", { name: "Verify certificate" })).toBeInTheDocument();
  });
});
