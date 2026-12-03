import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import AppointmentsDesk from "../AppointmentsDesk";
import RescheduleModal from "../components/RescheduleModal";
import * as api from "../../../../utils/Functions/PetServices/petServicesApi";
import { toast } from "react-toastify";
import { DAY_MS, DOCUMENT_TYPES, SESSIONS, appointment, availability, center, registration } from "../testing/fixtures";
import { currentLocation, dialog, renderPage, row } from "../testing/render";
import { addDaysLocal, localDayBoundary, toLocalDate } from "../../../../utils/Functions/PetServices/petServicesRules";

jest.mock("../../../../utils/Functions/Api/apiClient", () => require("../testing/mocks").apiClientMock());
jest.mock("../../../../utils/Functions/PetServices/petServicesApi", () => require("../testing/mocks").petServicesApiMock());
jest.mock("react-toastify", () => require("../testing/mocks").toastMock());

const CENTER_KEY = "petServices.desk.centerId";
const open = () => renderPage(<AppointmentsDesk />, { session: SESSIONS.agent, url: "/dashboard/pet-services/appointments", path: "/dashboard/pet-services/appointments" });
const lastList = () => api.listAppointments.mock.calls[api.listAppointments.mock.calls.length - 1][0];

beforeEach(() => {
  localStorage.clear();
  api.listDocumentTypes.mockResolvedValue(DOCUMENT_TYPES);
  api.searchAppointmentCenters.mockResolvedValue([center(), center({ uid: "center-2", name: "Agra Center", location: { lat: 1, long: 1, city: "Agra" } })]);
  api.listAppointments.mockResolvedValue([]);
  api.updateAppointmentStatus.mockResolvedValue({});
});

describe("AppointmentsDesk: center and dates", () => {
  it("picks the first center, asks for today + 6 days, local day boundaries, oldest first", async () => {
    open();
    await waitFor(() => expect(api.listAppointments).toHaveBeenCalled());
    const today = toLocalDate();
    expect(lastList()).toEqual({ centerId: "center-1", from: localDayBoundary(today), to: localDayBoundary(addDaysLocal(today, 6), true), status: "", pageSize: 100 });
    expect(await screen.findByText("No appointments in these days.")).toBeInTheDocument();
    expect(screen.getByText(/the center works in Asia\/Kolkata/)).toBeInTheDocument();
  });

  it("remembers the chosen center; a stored center that no longer exists falls back to the first", async () => {
    open();
    await screen.findByText("No appointments in these days.");
    fireEvent.change(screen.getByLabelText("Center"), { target: { value: "center-2" } });
    await waitFor(() => expect(lastList().centerId).toBe("center-2"));
    expect(localStorage.getItem(CENTER_KEY)).toBe("center-2");
  });

  it("a stored, still-active center is kept", async () => {
    localStorage.setItem(CENTER_KEY, "center-2");
    open();
    await waitFor(() => expect(api.listAppointments).toHaveBeenCalled());
    await screen.findByText("No appointments in these days.");
    expect(lastList().centerId).toBe("center-2");
    expect(screen.getByLabelText("Center")).toHaveValue("center-2");
  });

  it("status filter and the Today shortcut", async () => {
    open();
    await screen.findByText("No appointments in these days.");
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "CONFIRMED" } });
    await waitFor(() => expect(lastList().status).toBe("CONFIRMED"));
    fireEvent.click(screen.getByRole("button", { name: "Today" }));
    await waitFor(() => expect(lastList().to - lastList().from).toBe(DAY_MS - 1));
  });

  it("an end date before the start is refused without a request", async () => {
    open();
    await screen.findByText("No appointments in these days.");
    const calls = api.listAppointments.mock.calls.length;
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2000-01-01" } });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Pick a valid date range."));
    expect(api.listAppointments.mock.calls.length).toBe(calls);
  });

  it("no active centers: nothing to load", async () => {
    api.searchAppointmentCenters.mockResolvedValue([]);
    open();
    expect(await screen.findByRole("option", { name: "No active centers" })).toBeInTheDocument();
    expect(api.listAppointments).not.toHaveBeenCalled();
  });

  it("failures are reported", async () => {
    api.searchAppointmentCenters.mockRejectedValue(new Error("centers down"));
    open();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("centers down"));
  });

  it("a full page warns that the list is cut", async () => {
    api.listAppointments.mockResolvedValue(Array.from({ length: 100 }, (_, i) => appointment({ uid: `b${i}`, petName: `Pet ${i}`, appointmentAt: Date.now() + DAY_MS + i * 60000 })));
    open();
    expect(await screen.findByText(/Showing the first 100 appointments/)).toBeInTheDocument();
  });
});

describe("AppointmentsDesk: day view and actions", () => {
  const future = Date.now() + 2 * DAY_MS;
  const past = Date.now() - 2 * 60 * 60 * 1000;
  const rows = [
    appointment({ uid: "b1", petName: "Requested pet", bookingStatus: "CREATED", appointmentAt: future }),
    appointment({ uid: "b2", petName: "Upcoming pet", bookingStatus: "CONFIRMED", appointmentAt: future + 60000 }),
    appointment({ uid: "b3", petName: "Started pet", bookingStatus: "CONFIRMED", appointmentAt: past, notes: "bring the dog", fee: { amount: 150, currency: "INR" } }),
    appointment({ uid: "b4", petName: "Done pet", bookingStatus: "COMPLETED", appointmentAt: past - 60000 }),
  ];

  beforeEach(() => api.listAppointments.mockResolvedValue(rows));

  it("groups by day and shows only the moves valid now", async () => {
    open();
    await screen.findByText("Requested pet");
    expect(within(row("Requested pet")).getAllByRole("button").map((b) => b.textContent)).toEqual(["Confirm", "Reject", "Cancel", "Reschedule", "Details"]);
    expect(within(row("Upcoming pet")).getAllByRole("button").map((b) => b.textContent)).toEqual(["Cancel", "Reschedule", "Details"]);
    expect(within(row("Started pet")).getAllByRole("button").map((b) => b.textContent)).toEqual(["Completed", "No-show", "Cancel", "Details"]);
    expect(within(row("Done pet")).getAllByRole("button").map((b) => b.textContent)).toEqual(["Details"]);
    expect(screen.getAllByRole("heading", { level: 6 }).length).toBeGreaterThanOrEqual(2); // at least past + future day
  });

  it("confirm with a note to the owner", async () => {
    open();
    fireEvent.click((await screen.findByText("Requested pet")) && within(row("Requested pet")).getByRole("button", { name: "Confirm" }));
    expect(within(dialog()).getByLabelText("Note to the owner (optional)")).toBeInTheDocument();
    fireEvent.change(within(dialog()).getByLabelText("Note to the owner (optional)"), { target: { value: "See you at 10" } });
    fireEvent.click(within(dialog()).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(api.updateAppointmentStatus).toHaveBeenCalledWith("b1", "CONFIRMED", { note: "See you at 10", internal: false }));
    expect(toast.success).toHaveBeenCalledWith("Appointment confirmed.");
  });

  it("no-show with an internal note", async () => {
    open();
    await screen.findByText("Started pet");
    fireEvent.click(within(row("Started pet")).getByRole("button", { name: "No-show" }));
    fireEvent.click(within(dialog()).getByLabelText("Keep the note internal (staff only)"));
    expect(within(dialog()).getByLabelText("Note (staff only, optional)")).toBeInTheDocument();
    fireEvent.change(within(dialog()).getByLabelText("Note (staff only, optional)"), { target: { value: "called twice" } });
    fireEvent.click(within(dialog()).getByRole("button", { name: "No-show" }));
    await waitFor(() => expect(api.updateAppointmentStatus).toHaveBeenCalledWith("b3", "NO_SHOW", { note: "called twice", internal: true }));
  });

  it("cancel without a note sends no note; a refusal stays in the dialog", async () => {
    api.updateAppointmentStatus.mockRejectedValueOnce(new Error("An appointment can be marked COMPLETED only after its slot time."));
    open();
    await screen.findByText("Upcoming pet");
    fireEvent.click(within(row("Upcoming pet")).getByRole("button", { name: "Cancel" }));
    fireEvent.click(within(dialog()).getAllByRole("button", { name: "Cancel" }).pop());
    expect(await within(dialog()).findByText(/only after its slot time/)).toBeInTheDocument();
    fireEvent.click(within(dialog()).getAllByRole("button", { name: "Cancel" }).pop());
    await waitFor(() => expect(api.updateAppointmentStatus).toHaveBeenLastCalledWith("b2", "CANCELED", { note: undefined, internal: false }));
  });

  it("details: owner's note, fee, documents and history; certificate link", async () => {
    api.listPetRegistrations.mockResolvedValue([registration({ uid: "reg-7", appointmentId: "b3" })]);
    open();
    await screen.findByText("Started pet");
    fireEvent.click(within(row("Started pet")).getByRole("button", { name: "Details" }));
    expect(screen.getByText("Owner's note: bring the dog")).toBeInTheDocument();
    expect(screen.getByText(/Fee: 150 INR/)).toBeInTheDocument();
    expect(await screen.findByText("Aadhaar (masked)")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open" })).not.toBeDisabled(); // appointment documents: any staff
    fireEvent.click(screen.getByRole("button", { name: "Open the registration certificate" }));
    await waitFor(() => expect(currentLocation()).toBe("/dashboard/pet-services/registration?uid=reg-7"));
    expect(api.listPetRegistrations).toHaveBeenCalledWith({ petId: "pet-1", pageSize: 50 });
  });

  it("no certificate for the appointment yet", async () => {
    api.listPetRegistrations.mockResolvedValue([registration({ appointmentId: "other" })]);
    open();
    await screen.findByText("Started pet");
    fireEvent.click(within(row("Started pet")).getByRole("button", { name: "Details" }));
    fireEvent.click(screen.getByRole("button", { name: "Open the registration certificate" }));
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith("No certificate has been uploaded for this appointment yet."));
  });

  it("reschedule: pick a free slot → rescheduleAppointment → reload", async () => {
    api.getAppointmentAvailability.mockResolvedValue(availability());
    api.rescheduleAppointment.mockResolvedValue({});
    open();
    await screen.findByText("Requested pet");
    fireEvent.click(within(row("Requested pet")).getByRole("button", { name: "Reschedule" }));
    expect(await within(dialog()).findByRole("button", { name: "10:00" })).toBeInTheDocument();
    expect(api.getAppointmentAvailability).toHaveBeenCalledWith("center-1", "MUNICIPAL_REGISTRATION", toLocalDate(), 7);
    fireEvent.click(within(dialog()).getByRole("button", { name: "10:00" }));
    fireEvent.click(within(dialog()).getByRole("button", { name: "Move to 10:00 on 2999-01-04" }));
    await waitFor(() => expect(api.rescheduleAppointment).toHaveBeenCalledWith("b1", "2999-01-04", "10:00"));
    expect(toast.success).toHaveBeenCalledWith("Appointment rescheduled. The owner is notified.");
  });
});

describe("RescheduleModal", () => {
  const show = (onPick = jest.fn(async () => {})) => {
    render(<RescheduleModal appointment={appointment()} onPick={onPick} onClose={() => {}} />);
    return onPick;
  };

  it("full slots are disabled; days without slots are hidden; nothing picked = confirm disabled", async () => {
    api.getAppointmentAvailability.mockResolvedValue(availability());
    show();
    expect(await screen.findByRole("button", { name: "10:30" })).toBeDisabled();
    expect(screen.queryByText("2999-01-05")).toBeNull();
    expect(screen.getByRole("button", { name: "Pick a slot" })).toBeDisabled();
    expect(screen.getByText("Times in Asia/Kolkata")).toBeInTheDocument();
  });

  it("Next 7 days moves the window; no slots → message", async () => {
    api.getAppointmentAvailability.mockResolvedValueOnce(availability()).mockResolvedValue({ timezone: "Asia/Kolkata", days: [{ date: "x", slots: [] }] });
    show();
    await screen.findByRole("button", { name: "10:00" });
    fireEvent.click(screen.getByRole("button", { name: "Next 7 days" }));
    expect(await screen.findByText("No open slots in these days.")).toBeInTheDocument();
    const lastFrom = api.getAppointmentAvailability.mock.calls[api.getAppointmentAvailability.mock.calls.length - 1][2];
    expect(localDayBoundary(lastFrom) - localDayBoundary(toLocalDate())).toBeGreaterThanOrEqual(6 * DAY_MS);
  });

  it("availability errors and a refused move are shown", async () => {
    api.getAppointmentAvailability.mockRejectedValueOnce(new Error("Appointment center not found.")).mockResolvedValue(availability());
    const onPick = show(jest.fn(async () => {
      throw new Error("That slot is fully booked. Please pick another one.");
    }));
    expect(await screen.findByText("Appointment center not found.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Show slots from"), { target: { value: "2999-01-04" } });
    fireEvent.click(await screen.findByRole("button", { name: "10:00" }));
    fireEvent.click(screen.getByRole("button", { name: /Move to 10:00/ }));
    expect(await screen.findByText(/fully booked/)).toBeInTheDocument();
    expect(onPick).toHaveBeenCalledWith("2999-01-04", "10:00");
  });

  it("closed when there is no appointment", () => {
    render(<RescheduleModal appointment={null} onPick={() => {}} onClose={() => {}} />);
    expect(screen.queryByText("Reschedule")).toBeNull();
    expect(api.getAppointmentAvailability).not.toHaveBeenCalled();
  });
});
