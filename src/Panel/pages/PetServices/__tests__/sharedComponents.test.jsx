import React from "react";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import StatusBadge from "../components/StatusBadge";
import StatusTimeline from "../components/StatusTimeline";
import ConfirmWithReason from "../components/ConfirmWithReason";
import DocumentList, { openDocument } from "../components/DocumentList";
import ClaimBar from "../components/ClaimBar";
import useDocumentTypeLabels from "../components/useDocumentTypeLabels";
import * as api from "../../../../utils/Functions/PetServices/petServicesApi";
import { toast } from "react-toastify";
import { DOCUMENT_TYPES, SESSIONS, doc, history, registration } from "../testing/fixtures";

jest.mock("../../../../utils/Functions/Api/apiClient", () => require("../testing/mocks").apiClientMock());
jest.mock("../../../../utils/Functions/PetServices/petServicesApi", () => require("../testing/mocks").petServicesApiMock());
jest.mock("react-toastify", () => require("../testing/mocks").toastMock());

describe("StatusBadge", () => {
  it.each([
    ["PENDING_VERIFICATION", "Pending verification", "bg-warning"],
    ["POLICY_ISSUED", "Policy issued", "bg-success"],
    ["REJECTED", "Rejected", "bg-danger"],
    ["CREATED", "Requested", "bg-warning"],
    ["SOMETHING_NEW", "something new", "bg-secondary"],
  ])("%s → %s", (status, label, cls) => {
    render(<StatusBadge status={status} />);
    expect(screen.getByText(label)).toHaveClass(cls);
  });

  it("light badges get dark text so they stay readable", () => {
    render(<StatusBadge status="DRAFT" />);
    expect(screen.getByText("Draft")).toHaveClass("text-dark");
  });
});

describe("StatusTimeline", () => {
  it("lists newest first with event names, transitions, notes and staff-only markers", () => {
    const entries = [
      { at: 1000, by: "owner-1", role: "OWNER", from: null, to: "SUBMITTED", event: "SUBMITTED", visibility: "USER" },
      { at: 3000, by: "agent-1", role: "AGENT", from: "SUBMITTED", to: "SUBMITTED", event: "NOTE", note: "called owner", visibility: "INTERNAL" },
      { at: 2000, by: "agent-1", role: "AGENT", from: "SUBMITTED", to: "UNDER_REVIEW", note: "looking", visibility: "USER" },
    ];
    render(<StatusTimeline history={entries} />);
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("Internal note");
    expect(items[0]).toHaveTextContent("Staff only");
    expect(items[0]).toHaveTextContent("called owner");
    expect(items[0]).toHaveClass("border-warning");
    expect(items[1]).toHaveTextContent("Submitted → Under review");
    expect(items[1]).toHaveTextContent("looking");
    expect(items[2]).toHaveTextContent("Submitted");
    expect(items[2]).toHaveTextContent("(owner)");
    expect(items[2]).not.toHaveTextContent("Staff only");
  });

  it("shows an empty state and tolerates entries without actor/role/event", () => {
    const { rerender } = render(<StatusTimeline history={[]} />);
    expect(screen.getByText("No history yet.")).toBeInTheDocument();
    rerender(<StatusTimeline history={undefined} />);
    expect(screen.getByText("No history yet.")).toBeInTheDocument();
    rerender(<StatusTimeline history={[{ at: 1, from: "A", to: "B", event: "AUTO_EXPIRED" }]} />);
    expect(screen.getByText(/system/)).toBeInTheDocument();
    expect(screen.getByText("Expired automatically")).toBeInTheDocument();
  });

  it("does not mutate the history it is given", () => {
    const entries = history({ to: "A" }, { to: "B" });
    const copy = JSON.parse(JSON.stringify(entries));
    render(<StatusTimeline history={entries} />);
    expect(entries).toEqual(copy);
  });
});

describe("ConfirmWithReason", () => {
  const setup = (props = {}) => {
    const onConfirm = jest.fn(async () => {});
    const onClose = jest.fn();
    const utils = render(<ConfirmWithReason visible title="Reject" confirmLabel="Reject it" onConfirm={onConfirm} onClose={onClose} {...props} />);
    return { onConfirm, onClose, ...utils };
  };

  it("required reason: refuses empty, then sends trimmed reason and note", async () => {
    const { onConfirm } = setup({ requireReason: true });
    fireEvent.click(screen.getByRole("button", { name: "Reject it" }));
    expect(await screen.findByText(/A reason is required/)).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Reason \(shown to the owner, required\)/), { target: { value: "  blurry  " } });
    fireEvent.change(screen.getByLabelText(/Internal note/), { target: { value: " staff " } });
    fireEvent.click(screen.getByRole("button", { name: "Reject it" }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith({ reason: "blurry", note: "staff" }));
  });

  it("optional reason, no note field, custom label, extra children", async () => {
    const { onConfirm } = setup({ allowNote: false, reasonLabel: "Note to the owner (optional)", children: <span>extra field</span> });
    expect(screen.queryByLabelText(/Internal note/)).toBeNull();
    expect(screen.getByLabelText("Note to the owner (optional)")).toBeInTheDocument();
    expect(screen.getByText("extra field")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reject it" }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith({ reason: "", note: "" }));
  });

  it("an error from onConfirm keeps the dialog open with the message; Cancel closes", async () => {
    const { onConfirm, onClose } = setup();
    onConfirm.mockRejectedValue(new Error("Claim this application from the queue first."));
    fireEvent.click(screen.getByRole("button", { name: "Reject it" }));
    expect(await screen.findByText("Claim this application from the queue first.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reject it" })).not.toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("clears previous input when opened again", () => {
    const { rerender } = setup();
    fireEvent.change(screen.getByLabelText(/Message to the owner/), { target: { value: "old" } });
    rerender(<ConfirmWithReason visible={false} title="Reject" onConfirm={() => {}} onClose={() => {}} />);
    rerender(<ConfirmWithReason visible title="Reject" onConfirm={() => {}} onClose={() => {}} />);
    expect(screen.getByLabelText(/Message to the owner/)).toHaveValue("");
  });
});

describe("DocumentList", () => {
  const labels = Object.fromEntries(DOCUMENT_TYPES.map((t) => [t.code, t.label]));
  const docs = [
    doc("OWNER_AADHAAR", "pet-docs/u1/aadhaar.pdf", { sizeBytes: 300, reviewStatus: "ACCEPTED" }),
    doc("PET_HEALTH_CERTIFICATE", "pet-docs/u1/health.pdf", { sizeBytes: 3 * 1024 * 1024, reviewStatus: "REJECTED", rejectionReason: "expired", issuedAt: 1_700_000_000_000 }),
    doc("UNKNOWN_CODE", "pet-docs/u1/other.pdf", { sizeBytes: 0, contentType: undefined }),
  ];

  it("labels, file names, sizes, review states; Open disabled until the item is claimed", () => {
    render(<DocumentList documents={docs} entityType="INSURANCE_APPLICATION" uid="a1" canOpen={false} labels={labels} />);
    expect(screen.getByText("Aadhaar (masked)")).toBeInTheDocument();
    expect(screen.getByText("UNKNOWN_CODE")).toBeInTheDocument(); // falls back to the code
    expect(screen.getByText("aadhaar.pdf")).toBeInTheDocument();
    expect(screen.getByText(/application\/pdf · 1 KB/)).toBeInTheDocument();
    expect(screen.getByText(/3\.0 MB/)).toBeInTheDocument();
    expect(screen.getByText("Accepted")).toBeInTheDocument();
    expect(screen.getByText("expired")).toBeInTheDocument();
    expect(screen.getByText("Not reviewed")).toBeInTheDocument();
    expect(screen.getByText(/Claim this item to open its documents/)).toBeInTheDocument();
    screen.getAllByRole("button", { name: "Open" }).forEach((b) => expect(b).toBeDisabled());
  });

  it("empty list", () => {
    render(<DocumentList documents={[]} canOpen />);
    expect(screen.getByText("No documents attached.")).toBeInTheDocument();
  });

  it("Open fetches a fresh signed link for this record and opens it in a new tab without opener", async () => {
    const tab = { location: { href: "" }, opener: "x", close: jest.fn() };
    const open = jest.spyOn(window, "open").mockReturnValue(tab);
    api.getDocumentUrl.mockResolvedValue({ url: "https://signed.example/x", expiresAt: 1 });
    render(<DocumentList documents={docs.slice(0, 1)} entityType="INSURANCE_APPLICATION" uid="a1" canOpen labels={labels} />);
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(tab.location.href).toBe("https://signed.example/x"));
    expect(open).toHaveBeenCalledWith("", "_blank");
    expect(tab.opener).toBeNull();
    expect(api.getDocumentUrl).toHaveBeenCalledWith("pet-docs/u1/aadhaar.pdf", "INSURANCE_APPLICATION", "a1");
    open.mockRestore();
  });

  it("a refused link closes the blank tab and shows the backend's reason", async () => {
    const tab = { location: { href: "" }, close: jest.fn() };
    const open = jest.spyOn(window, "open").mockReturnValue(tab);
    api.getDocumentUrl.mockRejectedValue(new Error("Claim this record first."));
    await openDocument({ storagePath: "p", entityType: "PET_REGISTRATION", uid: "r1" });
    expect(tab.close).toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("Claim this record first.");
    open.mockRestore();
  });

  it("with pop-ups blocked the link opens in the current tab", async () => {
    const open = jest.spyOn(window, "open").mockReturnValue(null);
    const assign = jest.fn();
    const original = window.location;
    delete window.location;
    window.location = { assign };
    api.getDocumentUrl.mockResolvedValue({ url: "https://signed.example/y" });
    await openDocument({ storagePath: "p" });
    expect(assign).toHaveBeenCalledWith("https://signed.example/y");
    window.location = original;
    open.mockRestore();
  });

  it("review mode: accept / reject toggles, reason box only for rejections", () => {
    const onChoicesChange = jest.fn();
    const { rerender } = render(<DocumentList documents={docs.slice(0, 1)} canOpen reviewable choices={{}} onChoicesChange={onChoicesChange} labels={labels} />);
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    expect(onChoicesChange).toHaveBeenLastCalledWith({ "pet-docs/u1/aadhaar.pdf": { reviewStatus: "REJECTED" } });
    rerender(<DocumentList documents={docs.slice(0, 1)} canOpen reviewable choices={{ "pet-docs/u1/aadhaar.pdf": { reviewStatus: "REJECTED" } }} onChoicesChange={onChoicesChange} labels={labels} />);
    fireEvent.change(screen.getByLabelText("Rejection reason for OWNER_AADHAAR"), { target: { value: "cut off" } });
    expect(onChoicesChange).toHaveBeenLastCalledWith({ "pet-docs/u1/aadhaar.pdf": { reviewStatus: "REJECTED", rejectionReason: "cut off" } });
    fireEvent.click(screen.getByRole("button", { name: "Reject" })); // toggling the active choice clears it
    expect(onChoicesChange).toHaveBeenLastCalledWith({ "pet-docs/u1/aadhaar.pdf": { reviewStatus: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Accept" }));
    expect(onChoicesChange).toHaveBeenLastCalledWith({ "pet-docs/u1/aadhaar.pdf": { reviewStatus: "ACCEPTED" } });
  });

  it("no decision column outside review mode", () => {
    render(<DocumentList documents={docs.slice(0, 1)} canOpen labels={labels} />);
    expect(screen.queryByRole("button", { name: "Reject" })).toBeNull();
    expect(screen.queryByText("Your decision")).toBeNull();
  });
});

describe("ClaimBar", () => {
  const OPEN = ["PENDING_VERIFICATION"];
  const bar = (record, session, onChanged = jest.fn(async () => {})) => {
    render(<ClaimBar record={record} entityType="PET_REGISTRATION" openStatuses={OPEN} session={session} onChanged={onChanged} />);
    return onChanged;
  };

  it("renders nothing for closed items", () => {
    const { container } = render(<ClaimBar record={registration({ status: "VERIFIED" })} entityType="PET_REGISTRATION" openStatuses={OPEN} session={SESSIONS.agent} onChanged={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("unclaimed: Claim → claimWorkItem → reload", async () => {
    api.claimWorkItem.mockResolvedValue({});
    const onChanged = bar(registration(), SESSIONS.agent);
    expect(screen.getByText(/Not claimed yet/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Claim" }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(api.claimWorkItem).toHaveBeenCalledWith("PET_REGISTRATION", "reg-1");
    expect(toast.success).toHaveBeenCalledWith("Claimed.");
  });

  it("mine: Release → releaseWorkItem; a refusal is shown and nothing reloads", async () => {
    api.releaseWorkItem.mockRejectedValue(new Error("This item is not assigned to you."));
    const onChanged = bar(registration({ assignedTo: "agent-1" }), SESSIONS.agent);
    expect(screen.getByText("You are working on this item.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Claim" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Release" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("This item is not assigned to you."));
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("claimed by someone else: agents get no buttons, admins can release it", () => {
    bar(registration({ assignedTo: "agent-2" }), SESSIONS.agent);
    expect(screen.getByText("Claimed by agent-2.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("admin view", () => {
    bar(registration({ assignedTo: "agent-2" }), SESSIONS.admin);
    expect(screen.getByText(/As an admin you can act without claiming/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Release" })).toBeInTheDocument();
  });
});

describe("useDocumentTypeLabels", () => {
  it("maps codes to labels with one request per page load; failures leave codes as is", async () => {
    api.listDocumentTypes.mockResolvedValue(DOCUMENT_TYPES);
    const { result: firstLabels, unmount } = renderHook(() => useDocumentTypeLabels());
    await waitFor(() => expect(firstLabels.current.OWNER_AADHAAR).toBe("Aadhaar (masked)"));
    const { result: secondLabels } = renderHook(() => useDocumentTypeLabels());
    await waitFor(() => expect(secondLabels.current.POLICY_DOCUMENT).toBe("Policy document"));
    expect(api.listDocumentTypes).toHaveBeenCalledTimes(1);
    await act(async () => unmount());
  });
});
