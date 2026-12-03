import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import QuoteForm from "../components/QuoteForm";
import PaymentForm from "../components/PaymentForm";
import IssuePolicyForm from "../components/IssuePolicyForm";
import * as api from "../../../../utils/Functions/PetServices/petServicesApi";
import { POLICY_REQUIREMENT, QUOTES } from "../testing/fixtures";

jest.mock("../../../../utils/Functions/Api/apiClient", () => require("../testing/mocks").apiClientMock());
jest.mock("../../../../utils/Functions/PetServices/petServicesApi", () => require("../testing/mocks").petServicesApiMock());

const type = (label, value, index = 0) => fireEvent.change(screen.getAllByLabelText(label)[index], { target: { value } });
const fillQuote = (i, { insurer = "Acme", plan = "Gold", premium = "4500", sum = "100000", until = "2999-12-31" } = {}) => {
  type("Insurer", insurer, i);
  type("Plan", plan, i);
  type("Premium", premium, i);
  type("Sum insured", sum, i);
  type("Valid until", until, i);
};

describe("QuoteForm", () => {
  it("validates, then shares typed quotes", async () => {
    const onSubmit = jest.fn(async () => {});
    render(<QuoteForm visible existingQuotes={null} onSubmit={onSubmit} onClose={() => {}} />);
    expect(screen.getByText("Share quotes", { selector: ".modal-title" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Share with the owner" }));
    expect(await screen.findByText(/insurer and plan are required/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    fillQuote(0);
    type("Coverage summary (optional)", "Accidents");
    type("Internal note (staff only, optional)", "  best two  ");
    fireEvent.click(screen.getByRole("button", { name: "Share with the owner" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit).toHaveBeenCalledWith([{ insurerName: "Acme", planName: "Gold", premium: { amount: 4500, currency: "INR" }, sumInsured: 100000, validUntil: "2999-12-31", coverageSummary: "Accidents" }], "best two");
  });

  it("add up to 5 quotes, remove one, errors name the quote", async () => {
    const onSubmit = jest.fn(async () => {});
    render(<QuoteForm visible existingQuotes={null} onSubmit={onSubmit} onClose={() => {}} />);
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole("button", { name: "Add another quote" }));
    expect(screen.getAllByLabelText("Insurer")).toHaveLength(5);
    expect(screen.queryByRole("button", { name: "Add another quote" })).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[4]);
    expect(screen.getAllByLabelText("Insurer")).toHaveLength(4);
    [0, 1, 2].forEach((i) => fillQuote(i, { insurer: `Ins ${i}` }));
    fireEvent.click(screen.getByRole("button", { name: "Share with the owner" }));
    expect(await screen.findByText(/^Quote 4:/)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[3]);
    fireEvent.click(screen.getByRole("button", { name: "Share with the owner" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].map((q) => q.insurerName)).toEqual(["Ins 0", "Ins 1", "Ins 2"]);
  });

  it("revise: starts from the shared quotes (epoch validUntil → date) and keeps the form open on errors", async () => {
    const onSubmit = jest.fn(async () => {
      throw new Error("Claim this application from the queue first.");
    });
    render(<QuoteForm visible existingQuotes={QUOTES} onSubmit={onSubmit} onClose={() => {}} />);
    expect(screen.getByText("Revise quotes", { selector: ".modal-title" })).toBeInTheDocument();
    expect(screen.getAllByLabelText("Premium").map((i) => i.value)).toEqual(["2499", "3999"]);
    expect(screen.getAllByLabelText("Valid until")[0].value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(screen.getAllByLabelText("Coverage summary (optional)")[1]).toHaveValue("Accidents and illness");
    fireEvent.click(screen.getByRole("button", { name: "Share with the owner" }));
    expect(await screen.findByText("Claim this application from the queue first.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Share with the owner" })).not.toBeDisabled();
  });

  it("hidden when not visible", () => {
    render(<QuoteForm visible={false} onSubmit={() => {}} onClose={() => {}} />);
    expect(screen.queryByText("Share quotes")).toBeNull();
  });
});

describe("PaymentForm", () => {
  const quote = { quoteId: "q-1", insurerName: "Acme", planName: "Basic", premium: { amount: 2499, currency: "INR" } };

  it("amount comes from the accepted quote and cannot be edited; mode and reference required", async () => {
    const onSubmit = jest.fn(async () => {});
    render(<PaymentForm visible quote={quote} onSubmit={onSubmit} onClose={() => {}} />);
    expect(screen.getByText("Acme")).toBeInTheDocument();
    expect(screen.getByLabelText("Amount received")).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Record payment" }));
    expect(await screen.findByText("Choose how the premium was paid.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Paid by"), { target: { value: "UPI" } });
    fireEvent.click(screen.getByRole("button", { name: "Record payment" }));
    expect(await screen.findByText(/receipt or transaction reference/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Receipt / transaction reference"), { target: { value: "UPI-77" } });
    fireEvent.change(screen.getByLabelText("Received at (optional, default now)"), { target: { value: "2026-11-30T10:15" } });
    fireEvent.change(screen.getByLabelText("Internal note (staff only, optional)"), { target: { value: "cash desk" } });
    fireEvent.click(screen.getByRole("button", { name: "Record payment" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit).toHaveBeenCalledWith({ mode: "UPI", reference: "UPI-77", amount: 2499, currency: "INR", receivedAt: new Date("2026-11-30T10:15").getTime(), note: "cash desk" });
  });

  it("every payment mode is offered", () => {
    render(<PaymentForm visible quote={quote} onSubmit={() => {}} onClose={() => {}} />);
    expect(Array.from(screen.getByLabelText("Paid by").options).map((o) => o.value)).toEqual(["", "UPI", "CARD", "CASH", "BANK_TRANSFER", "CHEQUE", "OTHER"]);
  });

  it("no accepted quote: cannot record", () => {
    render(<PaymentForm visible quote={null} onSubmit={() => {}} onClose={() => {}} />);
    expect(screen.getByRole("button", { name: "Record payment" })).toBeDisabled();
  });

  it("backend refusal shown (e.g. amount mismatch after a re-quote)", async () => {
    const onSubmit = jest.fn(async () => {
      throw new Error("The amount must match the accepted premium (3999 INR).");
    });
    render(<PaymentForm visible quote={quote} onSubmit={onSubmit} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText("Paid by"), { target: { value: "CASH" } });
    fireEvent.change(screen.getByLabelText("Receipt / transaction reference"), { target: { value: "R1" } });
    fireEvent.click(screen.getByRole("button", { name: "Record payment" }));
    expect(await screen.findByText(/must match the accepted premium/)).toBeInTheDocument();
  });
});

describe("IssuePolicyForm", () => {
  const pdf = new File(["%PDF-1.4"], "policy.pdf", { type: "application/pdf" });
  const fillPolicy = () => {
    fireEvent.change(screen.getByLabelText("Policy number"), { target: { value: "P-1" } });
    fireEvent.change(screen.getByLabelText("End date"), { target: { value: "2999-01-01" } });
  };

  it("uploads each file through its signed link, then issues with the storage paths", async () => {
    api.listDocumentRequirements.mockResolvedValue([POLICY_REQUIREMENT]);
    api.uploadPolicyDocument.mockResolvedValue("pet-docs-staff/policies/a1/policy_document-1.pdf");
    const onIssue = jest.fn(async () => {});
    render(<IssuePolicyForm visible application={{ uid: "a1" }} quote={{ insurerName: "Acme", planName: "Basic", premium: { amount: 1, currency: "INR" }, sumInsured: 5 }} onIssue={onIssue} onClose={() => {}} />);
    const fileInput = await screen.findByLabelText(/Policy document \(required\)/);
    expect(api.listDocumentRequirements).toHaveBeenCalledWith("POLICY_ISSUANCE");
    expect(fileInput).toHaveAttribute("accept", "application/pdf");
    expect(screen.getByText(/application\/pdf · up to 10 MB/)).toBeInTheDocument();
    expect(screen.getByLabelText("Start date").value).toMatch(/^\d{4}-\d{2}-\d{2}$/); // defaults to today
    fillPolicy();
    fireEvent.click(screen.getByRole("button", { name: "Upload and issue" }));
    expect(await screen.findByText(/Attach Policy document/)).toBeInTheDocument();
    expect(api.uploadPolicyDocument).not.toHaveBeenCalled();
    fireEvent.change(fileInput, { target: { files: [pdf] } });
    fireEvent.click(screen.getByRole("button", { name: "Upload and issue" }));
    await waitFor(() => expect(onIssue).toHaveBeenCalled());
    expect(api.uploadPolicyDocument).toHaveBeenCalledWith("a1", "POLICY_DOCUMENT", pdf);
    expect(onIssue.mock.calls[0][0]).toMatchObject({ policyNumber: "P-1", endDate: "2999-01-01" });
    expect(onIssue.mock.calls[0][1]).toEqual([{ documentTypeCode: "POLICY_DOCUMENT", storagePath: "pet-docs-staff/policies/a1/policy_document-1.pdf" }]);
  });

  it("a failed upload stops before issuing and shows why", async () => {
    api.listDocumentRequirements.mockResolvedValue([POLICY_REQUIREMENT]);
    api.uploadPolicyDocument.mockRejectedValue(new Error("Upload of policy.pdf failed (HTTP 403). Try again."));
    const onIssue = jest.fn();
    render(<IssuePolicyForm visible application={{ uid: "a1" }} quote={null} onIssue={onIssue} onClose={() => {}} />);
    fireEvent.change(await screen.findByLabelText(/Policy document/), { target: { files: [pdf] } });
    fillPolicy();
    fireEvent.click(screen.getByRole("button", { name: "Upload and issue" }));
    expect(await screen.findByText(/HTTP 403/)).toBeInTheDocument();
    expect(onIssue).not.toHaveBeenCalled();
  });

  it("wrong file type is caught before any upload", async () => {
    api.listDocumentRequirements.mockResolvedValue([POLICY_REQUIREMENT]);
    render(<IssuePolicyForm visible application={{ uid: "a1" }} quote={null} onIssue={jest.fn()} onClose={() => {}} />);
    fireEvent.change(await screen.findByLabelText(/Policy document/), { target: { files: [new File(["x"], "photo.png", { type: "image/png" })] } });
    fillPolicy();
    fireEvent.click(screen.getByRole("button", { name: "Upload and issue" }));
    expect(await screen.findByText(/allowed types are application\/pdf/)).toBeInTheDocument();
    expect(api.uploadPolicyDocument).not.toHaveBeenCalled();
  });

  it("several files and optional types; no configured documents = issue without files", async () => {
    api.listDocumentRequirements.mockResolvedValue([]);
    const onIssue = jest.fn(async () => {});
    render(<IssuePolicyForm visible application={{ uid: "a1" }} quote={null} onIssue={onIssue} onClose={() => {}} />);
    expect(await screen.findByText(/No policy documents are configured/)).toBeInTheDocument();
    fillPolicy();
    fireEvent.click(screen.getByRole("button", { name: "Upload and issue" }));
    await waitFor(() => expect(onIssue).toHaveBeenCalledWith(expect.objectContaining({ policyNumber: "P-1" }), []));
  });

  it("multi-file requirement uploads every file in order", async () => {
    api.listDocumentRequirements.mockResolvedValue([{ ...POLICY_REQUIREMENT, maxFiles: 2 }, { documentTypeCode: "SCHEDULE", label: "Schedule", required: false, maxFiles: 1, allowedMimeTypes: ["application/pdf"] }]);
    api.uploadPolicyDocument.mockImplementation(async (uid, code, file) => `staff/${code}/${file.name}`);
    const onIssue = jest.fn(async () => {});
    render(<IssuePolicyForm visible application={{ uid: "a1" }} quote={null} onIssue={onIssue} onClose={() => {}} />);
    const input = await screen.findByLabelText(/Policy document \(required\)/);
    expect(input).toHaveAttribute("multiple");
    expect(screen.getByLabelText(/Schedule \(optional\)/)).not.toHaveAttribute("multiple");
    fireEvent.change(input, { target: { files: [pdf, new File(["%PDF"], "annex.pdf", { type: "application/pdf" })] } });
    fillPolicy();
    fireEvent.click(screen.getByRole("button", { name: "Upload and issue" }));
    await waitFor(() => expect(onIssue).toHaveBeenCalled());
    expect(onIssue.mock.calls[0][1]).toEqual([
      { documentTypeCode: "POLICY_DOCUMENT", storagePath: "staff/POLICY_DOCUMENT/policy.pdf" },
      { documentTypeCode: "POLICY_DOCUMENT", storagePath: "staff/POLICY_DOCUMENT/annex.pdf" },
    ]);
  });

  it("requirements that fail to load are reported", async () => {
    api.listDocumentRequirements.mockRejectedValue(new Error("A valid process is required."));
    render(<IssuePolicyForm visible application={{ uid: "a1" }} quote={null} onIssue={jest.fn()} onClose={() => {}} />);
    expect(await screen.findByText("A valid process is required.")).toBeInTheDocument();
  });
});
