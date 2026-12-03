import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import PetServicesSettings from "../PetServicesSettings";
import HealthCard from "../settings/HealthCard";
import RequirementsListEditor, { toRequirementRows } from "../settings/RequirementsListEditor";
import * as api from "../../../../utils/Functions/PetServices/petServicesApi";
import { toast } from "react-toastify";
import { DOCUMENT_TYPES, SESSIONS, appointmentType, center } from "../testing/fixtures";
import { dialog, renderPage, row } from "../testing/render";

jest.mock("../../../../utils/Functions/Api/apiClient", () => require("../testing/mocks").apiClientMock());
jest.mock("../../../../utils/Functions/PetServices/petServicesApi", () => require("../testing/mocks").petServicesApiMock());
jest.mock("react-toastify", () => require("../testing/mocks").toastMock());

const open = (tab = "documents", session = SESSIONS.admin) =>
  renderPage(<PetServicesSettings />, { session, url: `/dashboard/pet-services/settings?tab=${tab}`, path: "/dashboard/pet-services/settings" });
const HEALTH = { ready: true, checks: [{ name: "bucket", ok: true, detail: "milo-private-docs reachable" }] };

beforeEach(() => {
  api.getPetServicesHealth.mockResolvedValue(HEALTH);
  api.listDocumentTypes.mockResolvedValue(DOCUMENT_TYPES);
  api.listAppointmentTypes.mockResolvedValue([appointmentType()]);
  api.listAllAppointmentCenters.mockResolvedValue([center()]);
  api.saveDocumentType.mockResolvedValue({});
  api.saveAppointmentType.mockResolvedValue({});
  api.saveAppointmentCenter.mockResolvedValue({});
  api.getDocumentRequirementsSetting.mockResolvedValue({ key: "DOCUMENT_REQUIREMENTS.APPOINTMENT_BOOKING", value: [{ documentTypeCode: "OWNER_AADHAAR", required: true }], version: 3, updatedBy: "admin-1", updatedAt: 1_700_000_000_000 });
});

describe("PetServicesSettings: page", () => {
  it("agents get a notice and no requests", () => {
    open("documents", SESSIONS.agent);
    expect(screen.getByText("Pet services setup is for admins.")).toBeInTheDocument();
    expect(api.listDocumentTypes).not.toHaveBeenCalled();
    expect(api.getPetServicesHealth).not.toHaveBeenCalled();
  });

  it("admins: readiness + catalog, appointment types and every center (active and closed)", async () => {
    open();
    expect(await screen.findByText("Aadhaar (masked)")).toBeInTheDocument();
    expect(api.listDocumentTypes).toHaveBeenCalledWith();
    expect(api.listAppointmentTypes).toHaveBeenCalledWith();
    expect(api.listAllAppointmentCenters).toHaveBeenCalled();
    expect(screen.getByText("Ready")).toBeInTheDocument();
  });

  it("tabs switch and are marked selected; unknown tab falls back to documents", async () => {
    open("nonsense");
    await screen.findByText("Aadhaar (masked)");
    expect(screen.getByRole("tab", { name: "Document types" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("tab", { name: "Appointment types" }));
    expect(await screen.findByText("New appointment type")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Centers" }));
    expect(await screen.findByText("Noida Center")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Requirements" }));
    expect(await screen.findByRole("button", { name: "Save list" })).toBeInTheDocument();
  });

  it("a failed load is shown", async () => {
    api.listAppointmentTypes.mockRejectedValue(new Error("config down"));
    open();
    expect(await screen.findByText("config down")).toBeInTheDocument();
  });
});

describe("HealthCard", () => {
  it("not ready: failing checks marked Fix; Check again reloads", async () => {
    api.getPetServicesHealth.mockResolvedValueOnce({ ready: false, checks: [{ name: "indexes", ok: false, detail: "3 missing" }, { name: "bucket", ok: true, detail: "ok" }] });
    render(<HealthCard />);
    expect(await screen.findByText("Not ready")).toBeInTheDocument();
    const [indexes, bucket] = screen.getAllByRole("listitem");
    expect(indexes).toHaveTextContent(/Fix\s*indexes — 3 missing/);
    expect(bucket).toHaveTextContent(/OK\s*bucket — ok/);
    fireEvent.click(screen.getByRole("button", { name: "Check again" }));
    expect(await screen.findByText("Ready")).toBeInTheDocument();
    expect(api.getPetServicesHealth).toHaveBeenCalledTimes(2);
  });

  it("errors", async () => {
    api.getPetServicesHealth.mockRejectedValue(new Error("User not authorized for this operation."));
    render(<HealthCard />);
    expect(await screen.findByText("User not authorized for this operation.")).toBeInTheDocument();
  });
});

describe("Document types", () => {
  it("lists every type incl. inactive with files, sizes and max age", async () => {
    open();
    await screen.findByText("Aadhaar (masked)");
    expect(within(row("Aadhaar (masked)")).getByText(/up to 5 MB · 2 file\(s\)/)).toBeInTheDocument();
    expect(within(row("Health certificate")).getByText("30 days")).toBeInTheDocument();
    expect(within(row("Old form")).getByText("Inactive")).toBeInTheDocument();
    expect(within(row("Old form")).getByRole("button", { name: "Activate" })).toBeInTheDocument();
    expect(within(row("Aadhaar (masked)")).getByRole("button", { name: "Deactivate" })).toBeInTheDocument();
  });

  it("create: validates, then saves the whole type", async () => {
    open();
    await screen.findByText("Aadhaar (masked)");
    fireEvent.click(screen.getByRole("button", { name: "New document type" }));
    fireEvent.click(within(dialog()).getByRole("button", { name: "Save" }));
    expect(await within(dialog()).findByText(/Code: UPPER_SNAKE_CASE/)).toBeInTheDocument();
    fireEvent.change(within(dialog()).getByLabelText("Code"), { target: { value: "owner_pan" } });
    fireEvent.change(within(dialog()).getByLabelText("Label"), { target: { value: "PAN card" } });
    fireEvent.change(within(dialog()).getByLabelText("About"), { target: { value: "OWNER" } });
    fireEvent.click(within(dialog()).getByLabelText("image/png")); // untick one of the defaults
    fireEvent.change(within(dialog()).getByLabelText("Other file type"), { target: { value: "image/tiff" } });
    fireEvent.click(within(dialog()).getByRole("button", { name: "Add" }));
    fireEvent.change(within(dialog()).getByLabelText("Max age (days)"), { target: { value: "365" } });
    fireEvent.click(within(dialog()).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(api.saveDocumentType).toHaveBeenCalledWith({
        code: "OWNER_PAN",
        label: "PAN card",
        description: null,
        scope: "OWNER",
        allowedMimeTypes: ["application/pdf", "image/jpeg", "image/tiff"],
        maxSizeMB: 5,
        maxFiles: 1,
        maxAgeDays: 365,
        sortOrder: 0,
        status: "ACTIVE",
      })
    );
    expect(toast.success).toHaveBeenCalledWith("Document type created.");
    await waitFor(() => expect(api.listDocumentTypes).toHaveBeenCalledTimes(2)); // reloaded
  });

  it("edit: code locked, fields prefilled; backend errors stay in the dialog", async () => {
    api.saveDocumentType.mockRejectedValue(new Error("Could not create document type."));
    open();
    await screen.findByText("Aadhaar (masked)");
    fireEvent.click(within(row("Health certificate")).getByRole("button", { name: "Edit" }));
    expect(within(dialog()).getByLabelText("Code")).toBeDisabled();
    expect(within(dialog()).getByLabelText("Code")).toHaveValue("PET_HEALTH_CERTIFICATE");
    expect(within(dialog()).getByLabelText("Max age (days)")).toHaveValue(30);
    fireEvent.click(within(dialog()).getByRole("button", { name: "Save" }));
    expect(await within(dialog()).findByText("Could not create document type.")).toBeInTheDocument();
  });

  it("deactivate / activate send only code + status", async () => {
    open();
    await screen.findByText("Aadhaar (masked)");
    fireEvent.click(within(row("Aadhaar (masked)")).getByRole("button", { name: "Deactivate" }));
    await waitFor(() => expect(api.saveDocumentType).toHaveBeenCalledWith({ code: "OWNER_AADHAAR", status: "INACTIVE" }));
    fireEvent.click(within(row("Old form")).getByRole("button", { name: "Activate" }));
    await waitFor(() => expect(api.saveDocumentType).toHaveBeenCalledWith({ code: "OLD_FORM", status: "ACTIVE" }));
  });
});

describe("Requirements", () => {
  it("loads the first process with its version; switching process loads its own list", async () => {
    open("requirements");
    expect(await screen.findByText(/Version 3, saved by admin-1/)).toBeInTheDocument();
    expect(api.getDocumentRequirementsSetting).toHaveBeenCalledWith("APPOINTMENT_BOOKING");
    expect(screen.getByLabelText("Document 1")).toHaveValue("OWNER_AADHAAR");
    api.getDocumentRequirementsSetting.mockResolvedValue({ key: "DOCUMENT_REQUIREMENTS.POLICY_ISSUANCE", value: null, version: 0 });
    fireEvent.change(screen.getByLabelText("Process"), { target: { value: "POLICY_ISSUANCE" } });
    expect(await screen.findByText("Not set yet")).toBeInTheDocument();
    expect(screen.getByText(/No documents. Add one below./)).toBeInTheDocument();
  });

  it("save sends the list with the loaded version", async () => {
    api.saveDocumentRequirementsSetting.mockResolvedValue({ value: [{ documentTypeCode: "OWNER_AADHAAR", required: true }, { documentTypeCode: "PET_HEALTH_CERTIFICATE", required: true, maxFiles: 1 }], version: 4, updatedBy: "admin-1", updatedAt: 1 });
    open("requirements");
    await screen.findByText(/Version 3/);
    fireEvent.click(screen.getByRole("button", { name: "Add document" }));
    fireEvent.change(screen.getByLabelText("Document 2"), { target: { value: "PET_HEALTH_CERTIFICATE" } });
    fireEvent.change(screen.getByLabelText("Max files for document 2"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Save list" }));
    await waitFor(() =>
      expect(api.saveDocumentRequirementsSetting).toHaveBeenCalledWith(
        "APPOINTMENT_BOOKING",
        [{ documentTypeCode: "OWNER_AADHAAR", required: true }, { documentTypeCode: "PET_HEALTH_CERTIFICATE", required: true, maxFiles: 1 }],
        3
      )
    );
    expect(toast.success).toHaveBeenCalledWith("Saved (version 4).");
    expect(await screen.findByText(/Version 4/)).toBeInTheDocument();
  });

  it("someone else saved first: banner, newer version reloaded", async () => {
    const conflict = new api.PetServiceError("Setting was changed by someone else. Reload and try again.");
    api.saveDocumentRequirementsSetting.mockRejectedValue(conflict);
    open("requirements");
    await screen.findByText(/Version 3/);
    api.getDocumentRequirementsSetting.mockResolvedValue({ value: [], version: 5, updatedBy: "admin-2", updatedAt: 2 });
    fireEvent.click(screen.getByRole("button", { name: "Save list" }));
    expect(await screen.findByText(/Another admin saved this list/)).toBeInTheDocument();
    expect(await screen.findByText(/Version 5, saved by admin-2/)).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("other errors are toasted; invalid rows never reach the server; discard reloads", async () => {
    api.saveDocumentRequirementsSetting.mockRejectedValue(new Error("documentTypeCode OLD_FORM is not an active document type."));
    open("requirements");
    await screen.findByText(/Version 3/);
    fireEvent.click(screen.getByRole("button", { name: "Add document" }));
    fireEvent.click(screen.getByRole("button", { name: "Save list" }));
    expect(toast.error).toHaveBeenCalledWith("Pick a document type on every row.");
    expect(api.saveDocumentRequirementsSetting).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    fireEvent.click(await screen.findByRole("button", { name: "Save list" })); // reloaded: the blank row is gone
    expect(screen.queryByLabelText("Document 2")).toBeNull();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("documentTypeCode OLD_FORM is not an active document type."));
  });
});

describe("RequirementsListEditor", () => {
  const rows = [
    { documentTypeCode: "OWNER_AADHAAR", required: true, maxFiles: "" },
    { documentTypeCode: "PET_HEALTH_CERTIFICATE", required: false, maxFiles: "2" },
  ];
  const setup = (list = rows) => {
    const onChange = jest.fn();
    render(<RequirementsListEditor rows={list} onChange={onChange} types={DOCUMENT_TYPES} />);
    return onChange;
  };

  it("offers only active types not used on another row", () => {
    setup();
    const options = within(screen.getByLabelText("Document 2")).getAllByRole("option").map((o) => o.value);
    expect(options).toContain("PET_HEALTH_CERTIFICATE");
    expect(options).toContain("POLICY_DOCUMENT");
    expect(options).not.toContain("OWNER_AADHAAR"); // used on row 1
    expect(options).not.toContain("OLD_FORM"); // inactive
  });

  it("keeps an inactive / unknown code that is already stored, marked as such", () => {
    setup([{ documentTypeCode: "OLD_FORM", required: true, maxFiles: "" }]);
    expect(screen.getByRole("option", { name: "OLD_FORM (inactive or unknown)" })).toBeInTheDocument();
  });

  it("move, remove, toggle required, add", () => {
    const onChange = setup();
    expect(screen.getAllByRole("button", { name: "Move up" })[0]).toBeDisabled();
    expect(screen.getAllByRole("button", { name: "Move down" })[1]).toBeDisabled();
    fireEvent.click(screen.getAllByRole("button", { name: "Move down" })[0]);
    expect(onChange).toHaveBeenLastCalledWith([rows[1], rows[0]]);
    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]);
    expect(onChange).toHaveBeenLastCalledWith([rows[1]]);
    fireEvent.click(screen.getAllByLabelText("Required")[1]);
    expect(onChange).toHaveBeenLastCalledWith([rows[0], { ...rows[1], required: true }]);
    fireEvent.click(screen.getByRole("button", { name: "Add document" }));
    expect(onChange).toHaveBeenLastCalledWith([...rows, { documentTypeCode: "", required: true, maxFiles: "" }]);
  });

  it("toRequirementRows", () => {
    expect(toRequirementRows([{ documentTypeCode: "A", required: true, maxFiles: 2 }, { documentTypeCode: "B" }])).toEqual([
      { documentTypeCode: "A", required: true, maxFiles: 2 },
      { documentTypeCode: "B", required: false, maxFiles: "" },
    ]);
    expect(toRequirementRows(null)).toEqual([]);
  });
});

describe("Appointment types", () => {
  it("lists types with slots and fee", async () => {
    open("types");
    expect(await screen.findByText("Municipal registration")).toBeInTheDocument();
    expect(within(row("Municipal registration")).getByText(/30 min · 5 per slot · 30 days ahead/)).toBeInTheDocument();
    expect(within(row("Municipal registration")).getByText("150 INR")).toBeInTheDocument();
  });

  it("create with fee, auto-confirm and its own document list", async () => {
    open("types");
    await screen.findByText("Municipal registration");
    fireEvent.click(screen.getByRole("button", { name: "New appointment type" }));
    fireEvent.change(within(dialog()).getByLabelText("Code"), { target: { value: "vaccination_camp" } });
    fireEvent.change(within(dialog()).getByLabelText("Label"), { target: { value: "Vaccination camp" } });
    fireEvent.click(within(dialog()).getByLabelText("municipal")); // untick default
    fireEvent.click(within(dialog()).getByLabelText("health"));
    fireEvent.click(within(dialog()).getByLabelText("Confirm automatically"));
    fireEvent.click(within(dialog()).getByLabelText("Charges a fee (paid at the center)"));
    fireEvent.change(within(dialog()).getByLabelText("Fee"), { target: { value: "99" } });
    fireEvent.click(within(dialog()).getByLabelText(/Use its own document list/));
    fireEvent.click(within(dialog()).getByRole("button", { name: "Add document" }));
    fireEvent.change(within(dialog()).getByLabelText("Document 1"), { target: { value: "PET_HEALTH_CERTIFICATE" } });
    fireEvent.click(within(dialog()).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.saveAppointmentType).toHaveBeenCalled());
    expect(api.saveAppointmentType.mock.calls[0][0]).toMatchObject({
      code: "VACCINATION_CAMP",
      label: "Vaccination camp",
      allowedDepartments: ["HEALTH"],
      autoConfirm: true,
      fee: { amount: 99, currency: "INR" },
      requiredDocuments: [{ documentTypeCode: "PET_HEALTH_CERTIFICATE", required: true }],
      slotPolicy: { slotDurationMins: 30, defaultCapacity: 5, bookingWindowDays: 30, minLeadHours: 2, cancelCutoffHours: 12 },
    });
    expect(toast.success).toHaveBeenCalledWith("Appointment type created.");
  });

  it("edit: prefilled, code locked; invalid slot policy blocked before saving", async () => {
    open("types");
    await screen.findByText("Municipal registration");
    fireEvent.click(within(row("Municipal registration")).getByRole("button", { name: "Edit" }));
    expect(within(dialog()).getByLabelText("Code")).toBeDisabled();
    expect(within(dialog()).getByLabelText("Fee")).toHaveValue(150);
    fireEvent.change(within(dialog()).getByLabelText("Slot length (min)"), { target: { value: "1" } });
    fireEvent.click(within(dialog()).getByRole("button", { name: "Save" }));
    expect(await within(dialog()).findByText(/Slot length must be a whole number between 5 and 480/)).toBeInTheDocument();
    expect(api.saveAppointmentType).not.toHaveBeenCalled();
  });
});

describe("Centers", () => {
  it("lists centers with department, offered types and hours", async () => {
    open("centers");
    expect(await screen.findByText("Noida Center")).toBeInTheDocument();
    expect(within(row("Noida Center")).getByText("MON 10:00-13:00")).toBeInTheDocument();
    expect(within(row("Noida Center")).getByText("Municipal registration")).toBeInTheDocument();
  });

  it("create: types filtered by department, per-type settings, hours editor, location", async () => {
    open("centers");
    await screen.findByText("Noida Center");
    fireEvent.click(screen.getByRole("button", { name: "New center" }));
    fireEvent.change(within(dialog()).getByLabelText("Department"), { target: { value: "HEALTH" } });
    expect(within(dialog()).getByText("No active appointment types for this department.")).toBeInTheDocument();
    fireEvent.change(within(dialog()).getByLabelText("Department"), { target: { value: "MUNICIPAL" } });
    fireEvent.click(within(dialog()).getByLabelText("Municipal registration"));
    fireEvent.change(within(dialog()).getByLabelText("MUNICIPAL_REGISTRATION capacity"), { target: { value: "8" } });
    fireEvent.change(within(dialog()).getByLabelText("Name"), { target: { value: "Ghaziabad Center" } });
    fireEvent.change(within(dialog()).getByLabelText("Latitude"), { target: { value: "28.66" } });
    fireEvent.change(within(dialog()).getByLabelText("Longitude"), { target: { value: "77.45" } });
    fireEvent.change(within(dialog()).getByLabelText("City"), { target: { value: "Ghaziabad" } });
    fireEvent.click(within(dialog()).getByRole("button", { name: "Remove FRI window 1" })); // Friday closed
    fireEvent.click(within(dialog()).getAllByRole("button", { name: "+ hours" })[0]); // Monday afternoon
    fireEvent.change(within(dialog()).getByLabelText("Holidays (YYYY-MM-DD, comma separated)"), { target: { value: "2027-01-26" } });
    fireEvent.click(within(dialog()).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.saveAppointmentCenter).toHaveBeenCalled());
    const body = api.saveAppointmentCenter.mock.calls[0][0];
    expect(body).toMatchObject({
      name: "Ghaziabad Center",
      department: "MUNICIPAL",
      appointmentTypes: ["MUNICIPAL_REGISTRATION"],
      typeOverrides: { MUNICIPAL_REGISTRATION: { capacity: 8 } },
      location: { lat: 28.66, long: 77.45, city: "Ghaziabad", country: "India" },
      timezone: "Asia/Kolkata",
      holidays: ["2027-01-26"],
      status: "ACTIVE",
    });
    expect(body.weeklySchedule.MON).toEqual([{ start: "10:00", end: "13:00" }, { start: "14:00", end: "17:00" }]);
    expect(body.weeklySchedule.FRI).toBeUndefined();
    expect(body.uid).toBeUndefined();
    expect(toast.success).toHaveBeenCalledWith("Center created.");
  });

  it("edit keeps the uid and stored settings; a refused close is shown as the backend says", async () => {
    api.saveAppointmentCenter.mockRejectedValue(new Error("2 open appointment(s) would be affected. Reschedule or cancel them first."));
    open("centers");
    await screen.findByText("Noida Center");
    fireEvent.click(within(row("Noida Center")).getByRole("button", { name: "Edit" }));
    expect(within(dialog()).getByLabelText("Name")).toHaveValue("Noida Center");
    expect(within(dialog()).getByLabelText("MUNICIPAL_REGISTRATION capacity")).toHaveValue(10);
    expect(within(dialog()).getByLabelText("Holidays (YYYY-MM-DD, comma separated)")).toHaveValue("2026-12-25");
    fireEvent.change(within(dialog()).getByLabelText("Status"), { target: { value: "INACTIVE" } });
    fireEvent.click(within(dialog()).getByRole("button", { name: "Save" }));
    expect(await within(dialog()).findByText(/2 open appointment\(s\) would be affected/)).toBeInTheDocument();
    expect(api.saveAppointmentCenter.mock.calls[0][0]).toMatchObject({ uid: "center-1", status: "INACTIVE", typeOverrides: { MUNICIPAL_REGISTRATION: { capacity: 10 } } });
  });

  it("invalid input is caught before saving", async () => {
    open("centers");
    await screen.findByText("Noida Center");
    fireEvent.click(screen.getByRole("button", { name: "New center" }));
    fireEvent.click(within(dialog()).getByRole("button", { name: "Save" }));
    expect(await within(dialog()).findByText("Name is required.")).toBeInTheDocument();
    expect(api.saveAppointmentCenter).not.toHaveBeenCalled();
  });
});
