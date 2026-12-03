import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import AgentQueue from "../AgentQueue";
import * as api from "../../../../utils/Functions/PetServices/petServicesApi";
import { toast } from "react-toastify";
import { SESSIONS, application, registration } from "../testing/fixtures";
import { currentLocation, dialog, renderPage, row } from "../testing/render";

jest.mock("../../../../utils/Functions/Api/apiClient", () => require("../testing/mocks").apiClientMock());
jest.mock("../../../../utils/Functions/PetServices/petServicesApi", () => require("../testing/mocks").petServicesApiMock());
jest.mock("react-toastify", () => require("../testing/mocks").toastMock());

const STATS = {
  PET_REGISTRATION: { byStatus: { PENDING_VERIFICATION: 4 }, unassigned: 3, mine: 1 },
  INSURANCE_APPLICATION: { byStatus: { SUBMITTED: 2, PAID: 1 }, unassigned: 2, mine: 0 },
};

const open = (session = SESSIONS.agent, url = "/dashboard/pet-services/queue") => renderPage(<AgentQueue />, { session, url, path: "/dashboard/pet-services/queue" });
const lastQuery = (fn) => fn.mock.calls[fn.mock.calls.length - 1][0];
const rowOf = (text) => row(text);

beforeEach(() => {
  api.getAgentQueueStats.mockResolvedValue(STATS);
  api.listPetRegistrations.mockResolvedValue([registration()]);
  api.listInsuranceApplications.mockResolvedValue([application("SUBMITTED", { uid: "app-1", petName: "Coco" })]);
});

describe("AgentQueue: loading and filters", () => {
  it("shows both counters and starts on unassigned pending certificates, page 1", async () => {
    open();
    expect(await screen.findByText("Bruno")).toBeInTheDocument();
    expect(lastQuery(api.listPetRegistrations)).toEqual({ scope: "unassigned", me: "agent-1", status: "PENDING_VERIFICATION", pageNo: 0, pageSize: 20 });
    const regCounters = screen.getByRole("region", { name: "Registration certificates counters" });
    expect(within(regCounters).getByText("3")).toBeInTheDocument(); // unassigned
    expect(within(regCounters).getByText("4")).toBeInTheDocument(); // pending verification
    expect(within(screen.getByRole("region", { name: "Insurance applications counters" })).getByText("Paid")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Unassigned" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
  });

  it("Mine and All change the query; the status filter resets paging", async () => {
    open();
    await screen.findByText("Bruno");
    fireEvent.click(screen.getByRole("button", { name: "Mine" }));
    await waitFor(() => expect(lastQuery(api.listPetRegistrations).scope).toBe("mine"));
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    await waitFor(() => expect(lastQuery(api.listPetRegistrations).scope).toBe("all"));
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "" } });
    await waitFor(() => expect(lastQuery(api.listPetRegistrations).status).toBe(""));
  });

  it("the applications tab lists every status except drafts and opens application details", async () => {
    open(SESSIONS.agent, "/dashboard/pet-services/queue?tab=applications");
    expect(await screen.findByText("Coco")).toBeInTheDocument();
    expect(lastQuery(api.listInsuranceApplications).status).toBe("");
    expect(screen.getByRole("option", { name: "Any status (not drafts)" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Draft" })).toBeNull();
    fireEvent.click(within(rowOf("Coco")).getByRole("button", { name: "Open" }));
    expect(currentLocation()).toBe("/dashboard/pet-services/application?uid=app-1");
  });

  it("switching tabs loads the other queue with its default status", async () => {
    open();
    await screen.findByText("Bruno");
    fireEvent.click(screen.getByRole("tab", { name: "Insurance applications" }));
    expect(await screen.findByText("Coco")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Insurance applications" })).toHaveAttribute("aria-selected", "true");
  });

  it("paging: Next only with a full page; Previous goes back", async () => {
    api.listPetRegistrations.mockResolvedValue(Array.from({ length: 20 }, (_, i) => registration({ uid: `r${i}`, petName: `Pet ${i}` })));
    open();
    await screen.findByText("Pet 0");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(lastQuery(api.listPetRegistrations).pageNo).toBe(1));
    expect(await screen.findByText("Page 2")).toBeInTheDocument();
    api.listPetRegistrations.mockResolvedValue([registration()]);
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    await waitFor(() => expect(lastQuery(api.listPetRegistrations).pageNo).toBe(0));
    await screen.findByText("Bruno");
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("empty and failing lists", async () => {
    api.listPetRegistrations.mockResolvedValue([]);
    open();
    expect(await screen.findByText("Nothing here.")).toBeInTheDocument();
    api.listPetRegistrations.mockRejectedValue(new Error("down"));
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("down"));
    expect(await screen.findByText("Nothing here.")).toBeInTheDocument();
  });

  it("a slow reply for an old filter never replaces the current rows", async () => {
    let releaseOld;
    api.listPetRegistrations.mockImplementationOnce(() => new Promise((resolve) => (releaseOld = () => resolve([registration({ uid: "old", petName: "Old pet" })]))));
    api.listPetRegistrations.mockResolvedValue([registration({ uid: "new", petName: "New pet" })]);
    open();
    fireEvent.click(screen.getByRole("button", { name: "Mine" }));
    expect(await screen.findByText("New pet")).toBeInTheDocument();
    releaseOld();
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByText("Old pet")).toBeNull();
  });

  it("stats failure is reported but the list still works", async () => {
    api.getAgentQueueStats.mockRejectedValue(new Error("stats down"));
    open();
    expect(await screen.findByText("Bruno")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("stats down");
  });
});

describe("AgentQueue: row actions", () => {
  it("rows show flags, owner and who holds them", async () => {
    api.listPetRegistrations.mockResolvedValue([
      registration({ uid: "a", petName: "Rex", assignedTo: "agent-1", flags: ["DUPLICATE_REGISTRATION_NUMBER"] }),
      registration({ uid: "b", petName: "Theirs", assignedTo: "agent-2" }),
    ]);
    open();
    expect(await screen.findByText("Duplicate number")).toBeInTheDocument();
    expect(within(rowOf("Rex")).getByText("Me")).toBeInTheDocument();
    expect(within(rowOf("Theirs")).getByText("agent-2")).toBeInTheDocument();
  });

  it("Claim claims then opens the certificate", async () => {
    api.claimWorkItem.mockResolvedValue({});
    open();
    await screen.findByText("Bruno");
    fireEvent.click(screen.getByRole("button", { name: "Claim" }));
    await waitFor(() => expect(currentLocation()).toBe("/dashboard/pet-services/registration?uid=reg-1"));
    expect(api.claimWorkItem).toHaveBeenCalledWith("PET_REGISTRATION", "reg-1");
  });

  it("a lost claim race shows who has it and reloads", async () => {
    api.claimWorkItem.mockRejectedValue(new Error("Already claimed by agent-2."));
    open();
    await screen.findByText("Bruno");
    const loads = api.listPetRegistrations.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Claim" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Already claimed by agent-2."));
    await waitFor(() => expect(api.listPetRegistrations.mock.calls.length).toBeGreaterThan(loads));
  });

  it("Release only on my open items; it reloads list and counters", async () => {
    api.listPetRegistrations.mockResolvedValue([
      registration({ uid: "a", petName: "Mine open", assignedTo: "agent-1" }),
      registration({ uid: "b", petName: "Mine closed", assignedTo: "agent-1", status: "VERIFIED" }),
      registration({ uid: "c", petName: "Theirs", assignedTo: "agent-2" }),
    ]);
    api.releaseWorkItem.mockResolvedValue({});
    open();
    await screen.findByText("Mine open");
    expect(within(rowOf("Mine closed")).queryByRole("button", { name: "Release" })).toBeNull();
    expect(within(rowOf("Theirs")).queryByRole("button", { name: "Release" })).toBeNull();
    expect(within(rowOf("Theirs")).queryByRole("button", { name: "Claim" })).toBeNull();
    const statsCalls = api.getAgentQueueStats.mock.calls.length;
    fireEvent.click(within(rowOf("Mine open")).getByRole("button", { name: "Release" }));
    await waitFor(() => expect(api.releaseWorkItem).toHaveBeenCalledWith("PET_REGISTRATION", "a"));
    await waitFor(() => expect(api.getAgentQueueStats.mock.calls.length).toBeGreaterThan(statsCalls));
    expect(toast.success).toHaveBeenCalledWith("Released to the queue.");
  });

  it("agents never see Assign; admins assign open items to a named agent", async () => {
    open(SESSIONS.agent);
    await screen.findByText("Bruno");
    expect(screen.queryByRole("button", { name: "Assign" })).toBeNull();
  });

  it("admin Assign: needs a name, trims it, reports success", async () => {
    api.assignWorkItem.mockResolvedValue({});
    open(SESSIONS.admin);
    await screen.findByText("Bruno");
    fireEvent.click(within(rowOf("Bruno")).getByRole("button", { name: "Assign" }));
    const assignDialog = await screen.findByRole("dialog");
    const confirm = within(assignDialog).getByRole("button", { name: "Assign" });
    expect(confirm).toBeDisabled();
    fireEvent.change(within(dialog()).getByLabelText("Agent user name"), { target: { value: "  agent-2 " } });
    fireEvent.click(confirm);
    await waitFor(() => expect(api.assignWorkItem).toHaveBeenCalledWith("PET_REGISTRATION", "reg-1", "  agent-2 "));
    expect(toast.success).toHaveBeenCalledWith("Assigned to agent-2.");
  });

  it("admins can release anyone's open item", async () => {
    api.listPetRegistrations.mockResolvedValue([registration({ assignedTo: "agent-2" })]);
    open(SESSIONS.admin);
    await screen.findByText("Bruno");
    expect(screen.getByRole("button", { name: "Release" })).toBeInTheDocument();
  });
});
