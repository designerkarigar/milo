import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { LostFoundMarkReunitedModal } from "./LostFoundMarkReunitedModal";
import { LostFoundEditReportModal, reportToEditForm, validateReportEdit } from "./LostFoundEditReportModal";
import { LostFoundMightBeMyPetModal, sessionSentKey } from "./LostFoundMightBeMyPetModal";
import { LostFoundContactReporterModal } from "./LostFoundContactReporterModal";
import { fetchMyLostAndFoundReports } from "../../utils/Functions/LostFound/lostAndFoundApi";
import { createFoundPetMatchRequest } from "../../utils/Functions/LostFound/lostFoundMatchRequestApi";
import { toast } from "react-toastify";
import { elementBySelector, fileInputs } from "../../testSupport/dom";

jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn() } }));
jest.mock("../../components/PetLookupDatalists", () => ({ PetLookupDatalists: () => null, PET_BREED_LIST_ID: "breeds" }));
jest.mock("../../utils/Functions/Others/resolveS3Url", () => ({ resolveS3UrlForDisplay: (u) => u, parseAwsS3HttpUrlToObjectKey: () => "" }));
jest.mock("../../utils/Functions/LostFound/lostAndFoundApi", () => ({ fetchMyLostAndFoundReports: jest.fn() }));
jest.mock("../../utils/Functions/LostFound/lostFoundMatchRequestApi", () => ({ createFoundPetMatchRequest: jest.fn() }));

beforeEach(() => {
  URL.createObjectURL = jest.fn(() => "blob:preview");
  URL.revokeObjectURL = jest.fn();
  sessionStorage.clear();
});

describe("mark reunited", () => {
  const setup = (props = {}) => {
    const onConfirm = jest.fn();
    const onClose = jest.fn();
    const view = render(<LostFoundMarkReunitedModal isOpen onConfirm={onConfirm} onClose={onClose} submitting={false} {...props} />);
    return { onConfirm, onClose, ...view };
  };

  it("closed → nothing rendered", () => {
    render(<LostFoundMarkReunitedModal isOpen={false} onConfirm={jest.fn()} onClose={jest.fn()} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("confirms with the trimmed message and the chosen photo", () => {
    const { onConfirm, container } = setup();
    fireEvent.change(screen.getByLabelText("Reunion message (optional)"), { target: { value: "  Home at last  " } });
    const file = new File(["x"], "r.jpg", { type: "image/jpeg" });
    const [camera, gallery] = fileInputs();
    fireEvent.click(screen.getByRole("button", { name: /Camera/ }));
    fireEvent.click(screen.getByRole("button", { name: /Gallery/ }));
    fireEvent.change(gallery, { target: { files: [file] } });
    expect(elementBySelector(".reunion-photo-preview")).toHaveAttribute("src", "blob:preview");
    fireEvent.change(camera, { target: { files: [] } }); // cancelled picker keeps the photo
    fireEvent.click(screen.getByRole("button", { name: "Yes, Reunited" }));
    expect(onConfirm).toHaveBeenCalledWith({ reunionMessage: "Home at last", reunionPhotoFile: file });
    expect(container).toBeTruthy();
  });

  it("photo can be removed; replacing it revokes the old preview", () => {
    const { onConfirm } = setup();
    const [camera] = fileInputs();
    fireEvent.change(camera, { target: { files: [new File(["a"], "a.jpg")] } });
    fireEvent.change(camera, { target: { files: [new File(["b"], "b.jpg")] } });
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview");
    fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
    expect(elementBySelector(".reunion-photo-preview")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Yes, Reunited" }));
    expect(onConfirm).toHaveBeenCalledWith({ reunionMessage: "", reunionPhotoFile: null });
  });

  it("closes via Escape, overlay, Cancel and ×", () => {
    const { onClose } = setup();
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(elementBySelector(".modal-overlay"));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(4);
  });

  it("while saving nothing can be clicked or confirmed twice", () => {
    const { onClose, onConfirm, rerender } = setup({ submitting: true });
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(elementBySelector(".modal-overlay"));
    expect(onClose).not.toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
    rerender(<LostFoundMarkReunitedModal isOpen={false} onConfirm={onConfirm} onClose={onClose} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("edit report", () => {
  const REPORT = { name: "Bruno", breed: "Lab", gender: "MALE", color: "Brown", description: "Red collar", contactDetails: "99", phoneContactAllowed: 1, location: { city: "Pune", lat: 18.5, long: 0 } };

  it("form values and validation rules", () => {
    expect(reportToEditForm(REPORT)).toMatchObject({ gender: "male", phoneContactAllowed: true, emailContactAllowed: false, location: { city: "Pune", lat: 18.5, long: 0, zip: "" } });
    expect(reportToEditForm(null).location.lat).toBe("");
    expect(validateReportEdit({ location: {}, description: "x".repeat(2001), emailContactAllowed: true, contactDetails: " " })).toEqual({
      city: "City is required.", description: "Keep it under 2000 characters.", contactDetails: "Add contact details to share them.",
    });
    expect(validateReportEdit(reportToEditForm(REPORT))).toEqual({});
  });

  it("edits every field and saves; invalid forms show errors and don't save", () => {
    const onSave = jest.fn();
    const onClose = jest.fn();
    render(<LostFoundEditReportModal isOpen report={REPORT} onSave={onSave} onClose={onClose} submitting={false} />);
    const dialog = screen.getByRole("dialog", { name: "Edit report" });
    expect(within(dialog).getByLabelText("Pet name")).toHaveValue("Bruno");
    fireEvent.change(within(dialog).getByLabelText(/^City \*/), { target: { value: " " } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(within(dialog).getByText("City is required.")).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();

    const edits = { "Pet name": "Max", Breed: "Beagle", Colour: "Tan", Description: "Blue collar", "Last seen / found at": "MG Road", "PIN / ZIP": "400001", State: "MH", Country: "India", "Contact details": "x@y.z" };
    Object.entries(edits).forEach(([label, value]) => fireEvent.change(within(dialog).getByLabelText(label), { target: { value } }));
    fireEvent.change(within(dialog).getByLabelText(/^City \*/), { target: { value: "Mumbai" } }); // label also holds the error text
    fireEvent.change(within(dialog).getByLabelText("Gender"), { target: { value: "female" } });
    fireEvent.click(within(dialog).getByLabelText("Show my phone"));
    fireEvent.click(within(dialog).getByLabelText("Show my email"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(onSave).toHaveBeenCalledWith({
      name: "Max", breed: "Beagle", gender: "female", color: "Tan", description: "Blue collar", contactDetails: "x@y.z", phoneContactAllowed: false, emailContactAllowed: true,
      location: { address: "MG Road", city: "Mumbai", state: "MH", zip: "400001", country: "India", lat: 18.5, long: 0 },
    });
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("while saving: no save, no close", () => {
    const onSave = jest.fn();
    const onClose = jest.fn();
    render(<LostFoundEditReportModal isOpen report={REPORT} onSave={onSave} onClose={onClose} submitting />);
    fireEvent.click(screen.getByRole("button", { name: "Saving…" }));
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(elementBySelector(".modal-overlay"));
    expect(onSave).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("this might be my pet", () => {
  const ME = { uid: "u1" };
  // Waits for the "my lost reports" list the modal loads on open (the placeholder option stops saying "Loading…").
  const setup = async (props = {}) => {
    const onSent = jest.fn();
    const onClose = jest.fn();
    render(<LostFoundMightBeMyPetModal isOpen foundReportUid="f1" currentUser={ME} onSent={onSent} onClose={onClose} {...props} />);
    await screen.findByRole("option", { name: "I have not created a lost report yet" });
    return { onSent, onClose };
  };
  const longMessage = "This looks like Bruno, he has a red collar.";

  beforeEach(() => {
    fetchMyLostAndFoundReports.mockResolvedValue([
      { uid: "l1", status: "LOST", name: "Bruno", breed: "Lab", location: { city: "Pune" }, isMine: true },
      { uid: "l2", status: "LOST", name: "Not mine" },
      { uid: "l3", status: "REUNITED", name: "Old", isMine: true },
    ]);
  });

  it("lists only my active lost reports", async () => {
    await setup();
    expect(await screen.findByRole("option", { name: "Bruno · Lab · Pune" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Not mine|Old/ })).toBeNull();
  });

  it("needs a helpful message", async () => {
    await setup();
    fireEvent.change(screen.getByLabelText(/^Message/), { target: { value: "mine" } });
    fireEvent.click(screen.getByRole("button", { name: "Send Request" }));
    expect(screen.getByText(/at least 20 characters/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Message/), { target: { value: "mine!" } });
    expect(screen.queryByText(/at least 20 characters/)).toBeNull();
    expect(createFoundPetMatchRequest).not.toHaveBeenCalled();
  });

  it("sends with the linked lost report, remembers it this session, shows success", async () => {
    createFoundPetMatchRequest.mockResolvedValue({});
    const { onSent, onClose } = await setup();
    await screen.findByRole("option", { name: "Bruno · Lab · Pune" });
    fireEvent.change(screen.getByLabelText("Your lost pet report (optional)"), { target: { value: "l1" } });
    fireEvent.change(screen.getByLabelText(/^Message/), { target: { value: `  ${longMessage}  ` } });
    fireEvent.click(screen.getByRole("button", { name: "Send Request" }));
    expect(await screen.findByRole("heading", { name: "Request sent" })).toBeInTheDocument();
    expect(createFoundPetMatchRequest).toHaveBeenCalledWith("f1", { message: longMessage, lostReportId: "l1" });
    expect(sessionStorage.getItem(sessionSentKey("f1"))).toBe("1");
    expect(onSent).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("without a lost report; send failures are reported", async () => {
    createFoundPetMatchRequest.mockRejectedValueOnce(Object.assign(new Error("x"), { response: { data: { message: "You already asked" } } }));
    fetchMyLostAndFoundReports.mockRejectedValue(new Error("down"));
    await setup();
    expect(await screen.findByRole("option", { name: "I have not created a lost report yet" })).toBeEnabled();
    fireEvent.change(screen.getByLabelText(/^Message/), { target: { value: longMessage } });
    fireEvent.click(screen.getByRole("button", { name: "Send Request" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("You already asked"));
    expect(createFoundPetMatchRequest).toHaveBeenCalledWith("f1", { message: longMessage });
    expect(screen.getByRole("heading", { name: "Could this be your pet?" })).toBeInTheDocument();
  });

  it("missing found report id", async () => {
    await setup({ foundReportUid: " " });
    fireEvent.change(screen.getByLabelText(/^Message/), { target: { value: longMessage } });
    fireEvent.click(screen.getByRole("button", { name: "Send Request" }));
    expect(toast.error).toHaveBeenCalledWith("Missing found report.");
  });

  it("the backdrop closes the form", async () => {
    const { onClose } = await setup();
    fireEvent.click(elementBySelector(".modal-overlay"));
    expect(onClose).toHaveBeenCalled();
  });
});

describe("reporter contact", () => {
  const report = { contactDetails: "x@y.z", emailContactAllowed: true };

  it("copies shared details", async () => {
    Object.assign(navigator, { clipboard: { writeText: jest.fn().mockResolvedValue() } });
    const onClose = jest.fn();
    render(<LostFoundContactReporterModal isOpen report={report} onClose={onClose} />);
    expect(screen.getByText("x@y.z")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Copy details" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Copied to clipboard."));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("Email: x@y.z");
    navigator.clipboard.writeText.mockRejectedValue(new Error("denied"));
    fireEvent.click(screen.getByRole("button", { name: "Copy details" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Could not copy. Select and copy manually."));
    fireEvent.click(elementBySelector(".modal-overlay"));
    expect(onClose).toHaveBeenCalled();
  });

  it("nothing shared", () => {
    render(<LostFoundContactReporterModal isOpen report={{ contactDetails: "99" }} onClose={jest.fn()} />);
    expect(screen.getByText("This reporter has not shared contact details.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy details" })).toBeDisabled();
  });
});
