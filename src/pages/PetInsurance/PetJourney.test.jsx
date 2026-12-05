import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { PetJourney } from "./PetJourney";
import * as api from "../../utils/Functions/PetServices/ownerPetServicesApi";

// Explicit factory (an automock would load the real module, and with it the Firebase SDK).
jest.mock("../../utils/Functions/PetServices/ownerPetServicesApi", () =>
  Object.fromEntries(
    [
      "getPetJourney", "getPetRegistration", "listPetAppointments", "listDocumentRequirements", "getDocumentUrl", "uploadPrivateDocument",
      "submitPetRegistration", "resubmitPetRegistration", "getInsuranceApplication", "createInsuranceDraft", "updateInsuranceDraft",
      "submitInsuranceApplication", "withdrawInsuranceApplication", "acceptInsuranceQuote", "getInsurancePolicy", "listAppointmentTypes",
      "searchAppointmentCenters", "getAppointmentAvailability", "getAppointmentRequirements", "bookAppointment", "rescheduleAppointment", "cancelAppointment",
    ].map((name) => [name, jest.fn()])
  )
);
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
// Same user object on every render, like the real AuthContext.
const mockMember = { uid: "fb-uid" };
jest.mock("../../utils/hooks/useRequireLogin", () => ({ useRequireLogin: () => mockMember }));
jest.mock("react-toastify", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

const journey = (overrides = {}) => ({
  petId: "p1",
  petName: "Bruno",
  registration: { stage: "NOT_STARTED", appointmentId: null, registrationId: null },
  insurance: { stage: "NOT_STARTED", applicationId: null, policyId: null },
  nextActions: ["BOOK_REGISTRATION_APPOINTMENT", "UPLOAD_CERTIFICATE"],
  timeline: [],
  ...overrides,
});

const renderAt = (url) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/pet-insurance/:petId" element={<PetJourney />} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  api.listPetAppointments.mockResolvedValue([]);
  api.getPetRegistration.mockResolvedValue(null);
});

describe("PetJourney", () => {
  it("a new pet: next step is booking, and a certificate the member already has can be uploaded", async () => {
    api.getPetJourney.mockResolvedValue(journey());
    api.listDocumentRequirements.mockResolvedValue([{ documentTypeCode: "REG_CERT", label: "Registration certificate", required: true, maxFiles: 1, allowedMimeTypes: ["application/pdf"] }]);
    renderAt("/pet-insurance/p1");

    expect(await screen.findByText("Next: Book a registration appointment")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Bruno" })).toBeTruthy();
    expect(screen.getByText("Not registered")).toBeTruthy();
    expect(screen.getByText("Available once the registration certificate is uploaded.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "I already have one" }));
    expect(await screen.findByText("Upload the registration certificate")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Issued by (municipal corporation) *"), { target: { value: "Noida Authority" } });
    fireEvent.change(screen.getByLabelText("Registration number *"), { target: { value: "NOI-1" } });
    fireEvent.change(screen.getByLabelText("Issue date *"), { target: { value: "2026-01-10" } });
    fireEvent.click(screen.getByRole("button", { name: "Send for verification" }));

    // The required file is missing: nothing is sent.
    expect((await screen.findByRole("alert")).textContent).toMatch(/Upload: Registration certificate/);
    expect(api.submitPetRegistration).not.toHaveBeenCalled();
  });

  it("insurance draft: submit only with every document and the consent; then the page refreshes in place", async () => {
    api.getPetJourney.mockResolvedValue(
      journey({
        registration: { stage: "CERTIFICATE_UNDER_VERIFICATION", registrationId: "r1" },
        insurance: { stage: "DRAFT", applicationId: "a1" },
        nextActions: ["COMPLETE_APPLICATION"],
      })
    );
    const certificate = { documentTypeCode: "REG_CERT", storagePath: "pet-docs/fb-uid/reg.pdf", contentType: "application/pdf" };
    api.getPetRegistration.mockResolvedValue({ uid: "r1", status: "PENDING_VERIFICATION", registrationNumber: "NOI-1", corporationName: "Noida Authority", documents: [certificate] });
    api.listDocumentRequirements.mockResolvedValue([
      { documentTypeCode: "PET_PHOTO", label: "Pet photo", required: true, maxFiles: 1 },
      { documentTypeCode: "REG_CERT", label: "Registration certificate", required: true, maxFiles: 1 },
    ]);
    api.getInsuranceApplication.mockResolvedValue({ record: { uid: "a1", status: "DRAFT", documents: [certificate] }, checklist: [], readyToSubmit: false, consentVersion: "2026-11-v1" });
    renderAt("/pet-insurance/p1?step=insurance");

    expect(await screen.findByText("Pet insurance application")).toBeTruthy();
    // The certificate the backend attaches from the registration is shown but can't be removed (it would come back).
    expect(await screen.findByText("from your registration")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Remove/ })).toBeNull();
    const submit = screen.getByRole("button", { name: "Submit application" });
    expect(submit.disabled).toBe(true);
    expect(screen.getByText(/Upload every required document/)).toBeTruthy();

    // Documents complete (server says readyToSubmit) — still needs the consent tick.
    api.updateInsuranceDraft.mockResolvedValue({ record: { uid: "a1", status: "DRAFT", documents: [{ documentTypeCode: "PET_PHOTO", storagePath: "pet-docs/fb-uid/x.jpg" }] }, checklist: [], readyToSubmit: true });
    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));
    await waitFor(() => expect(api.updateInsuranceDraft).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByText(/Upload every required document/)).toBeNull());
    expect(screen.getByRole("button", { name: "Submit application" }).disabled).toBe(true);

    fireEvent.click(screen.getByLabelText("I agree"));
    api.submitInsuranceApplication.mockResolvedValue({ uid: "a1", status: "SUBMITTED" });
    fireEvent.click(screen.getByRole("button", { name: "Submit application" }));
    await waitFor(() => expect(api.submitInsuranceApplication).toHaveBeenCalledWith("a1", "2026-11-v1"));
    await waitFor(() => expect(api.getPetJourney).toHaveBeenCalledTimes(2));
    expect(screen.queryByText("Loading…")).toBeNull(); // refreshed in place, no full-page loader
  });

  it("quotes: accept a valid one; an expired one can't be accepted", async () => {
    window.confirm = jest.fn(() => true);
    api.getPetJourney.mockResolvedValue(journey({ registration: { stage: "REGISTERED", registrationId: "r1" }, insurance: { stage: "QUOTE_SHARED", applicationId: "a1" }, nextActions: ["REVIEW_QUOTE"] }));
    const future = Date.now() + 86400000;
    api.getInsuranceApplication.mockResolvedValue({
      record: {
        uid: "a1",
        status: "QUOTE_SHARED",
        quotes: [
          { quoteId: "q1", insurerName: "Acme", planName: "Gold", premium: { amount: 4000, currency: "INR" }, sumInsured: 100000, validUntil: future },
          { quoteId: "q2", insurerName: "Beta", planName: "Old", premium: { amount: 3000, currency: "INR" }, sumInsured: 50000, validUntil: Date.now() - 1000 },
        ],
      },
    });
    api.acceptInsuranceQuote.mockResolvedValue({});
    renderAt("/pet-insurance/p1?step=insurance");

    expect(await screen.findByText("Choose a quote")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Accept this quote" })).toHaveLength(1);
    expect(screen.getByText("Expired. Your agent will share a fresh quote.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Accept this quote" }));
    await waitFor(() => expect(api.acceptInsuranceQuote).toHaveBeenCalledWith("a1", "q1"));
  });

  it("shows the server's error with a retry", async () => {
    api.getPetJourney.mockRejectedValueOnce(new Error("Pet not found.")).mockResolvedValueOnce(journey());
    renderAt("/pet-insurance/p1");
    expect((await screen.findByRole("alert")).textContent).toMatch(/Pet not found\./);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Next: Book a registration appointment")).toBeTruthy();
  });
});
