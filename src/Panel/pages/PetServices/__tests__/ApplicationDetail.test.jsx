import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import ApplicationDetail from "../ApplicationDetail";
import * as api from "../../../../utils/Functions/PetServices/petServicesApi";
import { toast } from "react-toastify";
import { DOCUMENT_TYPES, POLICY_REQUIREMENT, SESSIONS, application, policy, registration } from "../testing/fixtures";
import { dialog, renderPage, row } from "../testing/render";

jest.mock("../../../../utils/Functions/Api/apiClient", () => require("../testing/mocks").apiClientMock());
jest.mock("../../../../utils/Functions/PetServices/petServicesApi", () => require("../testing/mocks").petServicesApiMock());
jest.mock("react-toastify", () => require("../testing/mocks").toastMock());

const open = (session = SESSIONS.agent) =>
  renderPage(<ApplicationDetail />, { session, url: "/dashboard/pet-services/application?uid=app-1", path: "/dashboard/pet-services/application" });
const actionsBar = () => screen.findByRole("toolbar", { name: "Application actions" });
const held = (status, extra) => application(status, { assignedTo: "agent-1", ...extra });
const ALL_MOVES = ["Start review", "Request documents", "Share quotes", "Revise quotes", "Share fresh quotes", "Reject", "Record payment", "Mark sent to insurer", "Issue policy"];
const visibleMoves = (bar) => ALL_MOVES.filter((label) => within(bar).queryByRole("button", { name: label }));
const clickMove = async (label) => fireEvent.click(within(await actionsBar()).getByRole("button", { name: label }));

const load = (app, { reg = registration({ status: "VERIFIED" }), canOpenDocuments = true } = {}) => {
  api.getInsuranceApplication.mockResolvedValue({ record: app, canOpenDocuments });
  api.getCurrentPetRegistration.mockResolvedValue(reg);
};

beforeEach(() => {
  api.listDocumentTypes.mockResolvedValue(DOCUMENT_TYPES);
  api.getInsurancePolicy.mockResolvedValue(policy());
});

describe("ApplicationDetail: buttons per status (holder)", () => {
  it.each([
    ["SUBMITTED", ["Start review"]],
    ["UNDER_REVIEW", ["Request documents", "Share quotes", "Reject"]],
    ["DOCUMENTS_REQUESTED", []],
    ["QUOTE_SHARED", ["Revise quotes", "Reject"]],
    ["PAYMENT_PENDING", ["Share fresh quotes", "Record payment"]],
    ["PAID", ["Reject", "Mark sent to insurer"]],
    ["SENT_TO_INSURER", ["Reject", "Issue policy"]],
    ["POLICY_ISSUED", []],
    ["REJECTED", []],
    ["WITHDRAWN", []],
  ])("%s → %j", async (status, expected) => {
    load(held(status));
    open();
    expect(visibleMoves(await actionsBar())).toEqual(expected);
  });

  it("not the holder: no moves for agents", async () => {
    load(application("UNDER_REVIEW", { assignedTo: "agent-2" }));
    open(SESSIONS.agent);
    expect(within(await actionsBar()).queryAllByRole("button")).toHaveLength(0);
  });

  it("admins act without claiming", async () => {
    load(application("UNDER_REVIEW"));
    open(SESSIONS.admin);
    expect(visibleMoves(await actionsBar())).toEqual(["Request documents", "Share quotes", "Reject"]);
  });
});

describe("ApplicationDetail: details", () => {
  it("application, payment, quotes with the accepted one, history incl. staff notes", async () => {
    load(held("PAID"));
    open();
    await actionsBar();
    expect(screen.getByText("owner-1")).toBeInTheDocument();
    expect(screen.getByText(/Accident · sum insured 50,000/)).toBeInTheDocument();
    expect(screen.getByText(/Accepted \(2026-11-v1\)/)).toBeInTheDocument();
    expect(screen.getByText(/2,?499 INR · upi · ref UPI-1/)).toBeInTheDocument();
    expect(row("Acme · Basic")).toHaveTextContent("Accepted");
    expect(row("Zen · Plus")).not.toHaveTextContent("Accepted");
    expect(screen.getByText("Accidents and illness")).toBeInTheDocument();
    expect(screen.getByText("Staff only")).toBeInTheDocument();
  });

  it("the current certificate links to its review page", async () => {
    load(held("SUBMITTED"), { reg: registration({ uid: "reg-9", status: "PENDING_VERIFICATION" }) });
    open();
    await actionsBar();
    expect(screen.getByRole("link", { name: /NDA-123/ })).toHaveAttribute("href", "/dashboard/pet-services/registration?uid=reg-9");
    expect(api.getCurrentPetRegistration).toHaveBeenCalledWith("pet-1");
  });

  it("a failed certificate lookup is treated as none on file", async () => {
    load(held("SUBMITTED"));
    api.getCurrentPetRegistration.mockRejectedValue(new Error("x"));
    open();
    expect(await screen.findByText("Not on file")).toBeInTheDocument();
  });

  it("load errors", async () => {
    api.getInsuranceApplication.mockRejectedValue(new Error("Application not found."));
    open();
    expect(await screen.findByText("Application not found.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the queue" })).toHaveAttribute("href", "/dashboard/pet-services/queue?tab=applications");
  });

  it("issued: read-only policy with its documents (staff may always open them)", async () => {
    load(held("POLICY_ISSUED"));
    open();
    expect(await screen.findByText("POL-777")).toBeInTheDocument();
    expect(api.getInsurancePolicy).toHaveBeenCalledWith("pol-1");
    expect(screen.getByText("INS-9")).toBeInTheDocument();
    expect(screen.getByText("2026-12-01 → 2027-11-30")).toBeInTheDocument();
    expect(row("policy.pdf")).toHaveTextContent("Accepted");
    expect(within(row("policy.pdf")).getByRole("button", { name: "Open" })).toBeEnabled();
  });

  it("a policy that can't be loaded shows why", async () => {
    load(held("POLICY_ISSUED"));
    api.getInsurancePolicy.mockRejectedValue(new Error("Policy not found."));
    open();
    expect(await screen.findByText("Policy not found.")).toBeInTheDocument();
  });
});

describe("ApplicationDetail: quote gate (backend checks the CURRENT certificate)", () => {
  it("not verified: button disabled, warning with a link to the certificate", async () => {
    load(held("UNDER_REVIEW"), { reg: registration({ status: "PENDING_VERIFICATION" }) });
    open();
    expect(within(await actionsBar()).getByRole("button", { name: "Share quotes" })).toBeDisabled();
    expect(screen.getByText(/Quotes can be shared only after/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the certificate" })).toHaveAttribute("href", "/dashboard/pet-services/registration?uid=reg-1");
  });

  it("no certificate at all: still blocked", async () => {
    load(held("UNDER_REVIEW"), { reg: null });
    open();
    expect(within(await actionsBar()).getByRole("button", { name: "Share quotes" })).toBeDisabled();
  });

  it("verified: enabled, no warning", async () => {
    load(held("UNDER_REVIEW"));
    open();
    expect(within(await actionsBar()).getByRole("button", { name: "Share quotes" })).toBeEnabled();
    expect(screen.queryByText(/Quotes can be shared only after/)).not.toBeInTheDocument();
  });
});

describe("ApplicationDetail: status moves", () => {
  beforeEach(() => api.updateInsuranceApplicationStatus.mockResolvedValue({}));

  it("start review carries the document decisions made on the page", async () => {
    load(held("SUBMITTED"));
    open();
    await actionsBar();
    fireEvent.click(within(row("aadhaar.pdf")).getByRole("button", { name: "Accept" }));
    await clickMove("Start review");
    fireEvent.click(within(dialog()).getByRole("button", { name: "Start review" }));
    await waitFor(() =>
      expect(api.updateInsuranceApplicationStatus).toHaveBeenCalledWith("app-1", {
        status: "UNDER_REVIEW",
        reason: "",
        note: "",
        documentReviews: [{ storagePath: "pet-docs/u1/aadhaar.pdf", reviewStatus: "ACCEPTED" }],
        insurerReference: undefined,
      })
    );
    expect(toast.success).toHaveBeenCalledWith("Application moved to start review.");
    await waitFor(() => expect(api.getInsuranceApplication).toHaveBeenCalledTimes(2));
  });

  it.each([
    ["Request documents", "DOCUMENTS_REQUESTED"],
    ["Reject", "REJECTED"],
  ])("%s needs a reason the owner sees", async (label, status) => {
    load(held("UNDER_REVIEW"));
    open();
    await clickMove(label);
    fireEvent.click(within(dialog()).getByRole("button", { name: label }));
    expect(await within(dialog()).findByText(/A reason is required/)).toBeInTheDocument();
    fireEvent.change(within(dialog()).getByLabelText(/Reason \(shown to the owner/), { target: { value: "Need a clearer health certificate" } });
    fireEvent.change(within(dialog()).getByLabelText(/Internal note/), { target: { value: "owner called" } });
    fireEvent.click(within(dialog()).getByRole("button", { name: label }));
    await waitFor(() => expect(api.updateInsuranceApplicationStatus).toHaveBeenCalledWith("app-1", expect.objectContaining({ status, reason: "Need a clearer health certificate", note: "owner called" })));
  });

  it("mark sent to insurer with an optional insurer reference", async () => {
    load(held("PAID"));
    open();
    await clickMove("Mark sent to insurer");
    fireEvent.change(within(dialog()).getByLabelText("Insurer reference (optional)"), { target: { value: " INS-42 " } });
    fireEvent.click(within(dialog()).getByRole("button", { name: "Mark sent to insurer" }));
    await waitFor(() => expect(api.updateInsuranceApplicationStatus).toHaveBeenCalledWith("app-1", expect.objectContaining({ status: "SENT_TO_INSURER", insurerReference: "INS-42" })));
  });

  it("a refused move shows the backend's message in the dialog", async () => {
    api.updateInsuranceApplicationStatus.mockRejectedValue(new Error("The application changed meanwhile. Reload and try again."));
    load(held("SUBMITTED"));
    open();
    await clickMove("Start review");
    fireEvent.click(within(dialog()).getByRole("button", { name: "Start review" }));
    expect(await within(dialog()).findByText(/changed meanwhile/)).toBeInTheDocument();
  });
});

describe("ApplicationDetail: quotes, payment and policy forms", () => {
  it("share quotes → shareInsuranceQuote with the typed quotes", async () => {
    api.shareInsuranceQuote.mockResolvedValue({});
    load(held("UNDER_REVIEW"));
    open();
    await clickMove("Share quotes");
    fireEvent.change(within(dialog()).getByLabelText("Insurer"), { target: { value: "Acme" } });
    fireEvent.change(within(dialog()).getByLabelText("Plan"), { target: { value: "Gold" } });
    fireEvent.change(within(dialog()).getByLabelText("Premium"), { target: { value: "4500" } });
    fireEvent.change(within(dialog()).getByLabelText("Sum insured"), { target: { value: "100000" } });
    fireEvent.change(within(dialog()).getByLabelText("Valid until"), { target: { value: "2999-12-31" } });
    fireEvent.click(within(dialog()).getByRole("button", { name: "Share with the owner" }));
    await waitFor(() =>
      expect(api.shareInsuranceQuote).toHaveBeenCalledWith("app-1", [{ insurerName: "Acme", planName: "Gold", premium: { amount: 4500, currency: "INR" }, sumInsured: 100000, validUntil: "2999-12-31" }], undefined)
    );
    expect(toast.success).toHaveBeenCalledWith("Quotes shared with the owner.");
  });

  it("revise quotes starts from the quotes the owner sees", async () => {
    load(held("QUOTE_SHARED"));
    open();
    await clickMove("Revise quotes");
    expect(within(dialog()).getByText("Revise quotes")).toBeInTheDocument();
    expect(within(dialog()).getAllByLabelText("Insurer").map((input) => input.value)).toEqual(["Acme", "Zen"]);
  });

  it("record payment: amount locked to the accepted quote", async () => {
    api.recordInsurancePayment.mockResolvedValue({});
    load(held("PAYMENT_PENDING"));
    open();
    await clickMove("Record payment");
    expect(within(dialog()).getByLabelText("Amount received")).toBeDisabled();
    expect(within(dialog()).getByLabelText("Amount received")).toHaveValue(formatPremium(2499));
    fireEvent.change(within(dialog()).getByLabelText("Paid by"), { target: { value: "BANK_TRANSFER" } });
    fireEvent.change(within(dialog()).getByLabelText("Receipt / transaction reference"), { target: { value: "NEFT-77" } });
    fireEvent.click(within(dialog()).getByRole("button", { name: "Record payment" }));
    await waitFor(() => expect(api.recordInsurancePayment).toHaveBeenCalledWith("app-1", { mode: "BANK_TRANSFER", reference: "NEFT-77", amount: 2499, currency: "INR" }));
    expect(toast.success).toHaveBeenCalledWith("Payment recorded.");
  });

  it("issue policy: upload the PDF, then issue with its storage path", async () => {
    // Answer like the network does (next task), not in the same microtask as the click that opened the form.
    api.listDocumentRequirements.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve([POLICY_REQUIREMENT]), 0)));
    api.uploadPolicyDocument.mockResolvedValue("pet-docs-staff/policies/app-1/policy_document-1.pdf");
    api.issueInsurancePolicy.mockResolvedValue({ record: {}, policy: {} });
    load(held("SENT_TO_INSURER"));
    open();
    await clickMove("Issue policy");
    const pdf = new File(["%PDF"], "policy.pdf", { type: "application/pdf" });
    fireEvent.change(await within(dialog()).findByLabelText(/Policy document \(required\)/), { target: { files: [pdf] } });
    fireEvent.change(within(dialog()).getByLabelText("Policy number"), { target: { value: "POL-1" } });
    fireEvent.change(within(dialog()).getByLabelText("End date"), { target: { value: "2999-01-01" } });
    fireEvent.click(within(dialog()).getByRole("button", { name: "Upload and issue" }));
    await waitFor(() => expect(api.issueInsurancePolicy).toHaveBeenCalled());
    expect(api.uploadPolicyDocument).toHaveBeenCalledWith("app-1", "POLICY_DOCUMENT", pdf);
    expect(api.issueInsurancePolicy.mock.calls[0][1]).toMatchObject({
      policyNumber: "POL-1",
      endDate: "2999-01-01",
      documents: [{ documentTypeCode: "POLICY_DOCUMENT", storagePath: "pet-docs-staff/policies/app-1/policy_document-1.pdf" }],
    });
    expect(toast.success).toHaveBeenCalledWith("Policy issued. The owner has been notified.");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument()); // the page closes the form
  });
});

function formatPremium(amount) {
  return `${amount.toLocaleString()} INR`;
}
