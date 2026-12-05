import { restartAddPetPipeline, startAddPetPipeline, startPetDetectionForDraft } from "./startAddPetPipeline";
import { claimPetCreationIfPending, createPetDraft, getPetDraft, subscribePetDrafts, updatePetDraft } from "./addPetDraftStore";
import { detectPetFromImage } from "./detectPetFromImage";
import { uploadPetImageToFirebase } from "./uploadPetImageToFirebase";

jest.mock("./detectPetFromImage", () => ({ detectPetFromImage: jest.fn() }));
jest.mock("./uploadPetImageToFirebase", () => ({ uploadPetImageToFirebase: jest.fn() }));

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  jest.clearAllMocks();
  URL.createObjectURL = jest.fn(() => "blob:preview");
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
});

describe("draft store", () => {
  it("create, update, get and subscribe", () => {
    const listener = jest.fn();
    const unsubscribe = subscribePetDrafts(listener);
    const draft = createPetDraft({ name: "Bruno" });
    expect(draft).toMatchObject({ name: "Bruno", uploadStatus: "pending", createPetStatus: "pending" });
    expect(createPetDraft({ id: "fixed" }).id).toBe("fixed");
    expect(updatePetDraft(draft.id, { breed: "Lab" })).toMatchObject({ name: "Bruno", breed: "Lab" });
    expect(updatePetDraft("missing", {})).toBeNull();
    expect(getPetDraft(draft.id).breed).toBe("Lab");
    expect(getPetDraft("")).toBeNull();
    expect(getPetDraft("missing")).toBeNull();
    expect(listener).toHaveBeenCalledTimes(3);
    unsubscribe();
    updatePetDraft(draft.id, {});
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it("only one caller can claim pet creation, and only when ready", () => {
    const { id } = createPetDraft();
    expect(claimPetCreationIfPending(id)).toBe(false); // no name / photo yet
    updatePetDraft(id, { name: "B", firebaseUrl: "u" });
    expect(claimPetCreationIfPending(id)).toBe(true);
    expect(claimPetCreationIfPending(id)).toBe(false);
    expect(getPetDraft(id).createPetStatus).toBe("processing");
    const created = createPetDraft({ name: "B", firebaseUrl: "u", createdPetUid: "p1" });
    expect(claimPetCreationIfPending(created.id)).toBe(false);
    expect(claimPetCreationIfPending("missing")).toBe(false);
  });
});

describe("add-pet pipeline", () => {
  it("uploads, then runs AI detection on the uploaded URL", async () => {
    uploadPetImageToFirebase.mockResolvedValue("https://img/1.jpg");
    detectPetFromImage.mockResolvedValue({ breed: "Lab" });
    const file = new Blob(["x"]);
    const id = startAddPetPipeline({ file, currentUser: { uid: "u" } });
    expect(getPetDraft(id)).toMatchObject({ previewUrl: "blob:preview", uploadStatus: "uploading", aiStatus: "pending" });
    await flush();
    await flush();
    expect(uploadPetImageToFirebase).toHaveBeenCalledWith({ file, currentUser: { uid: "u" } });
    expect(detectPetFromImage).toHaveBeenCalledWith("https://img/1.jpg");
    expect(getPetDraft(id)).toMatchObject({ firebaseUrl: "https://img/1.jpg", uploadStatus: "done", aiStatus: "done", aiResult: { breed: "Lab" } });
  });

  it("upload failure marks the draft and skips AI", async () => {
    uploadPetImageToFirebase.mockRejectedValue(new Error("quota"));
    const id = startAddPetPipeline({ file: new Blob(["x"]) });
    await flush();
    expect(getPetDraft(id)).toMatchObject({ uploadStatus: "failed", error: "quota" });
    expect(detectPetFromImage).not.toHaveBeenCalled();
  });

  it("AI failure marks aiStatus failed", async () => {
    uploadPetImageToFirebase.mockResolvedValue("https://img/2.jpg");
    detectPetFromImage.mockRejectedValue(new Error("vision down"));
    const id = startAddPetPipeline({ file: new Blob(["x"]) });
    await flush();
    await flush();
    expect(getPetDraft(id)).toMatchObject({ aiStatus: "failed", aiError: "vision down" });
  });

  it("a result for a replaced photo is ignored", async () => {
    const { id } = createPetDraft({ firebaseUrl: "old" });
    let resolveAi;
    detectPetFromImage.mockReturnValue(new Promise((r) => (resolveAi = r)));
    startPetDetectionForDraft(id, "old");
    await flush();
    updatePetDraft(id, { firebaseUrl: "new" });
    resolveAi({ breed: "Old" });
    await flush();
    expect(getPetDraft(id).aiResult).toBeNull();

    let rejectAi;
    detectPetFromImage.mockReturnValue(new Promise((_, r) => (rejectAi = r)));
    startPetDetectionForDraft(id, "new");
    await flush();
    updatePetDraft(id, { firebaseUrl: "newer" });
    rejectAi(new Error("x"));
    await flush();
    expect(getPetDraft(id).aiStatus).toBe("pending");
  });

  it("detection is skipped for missing ids/urls or a stale URL", async () => {
    startPetDetectionForDraft("", "u");
    startPetDetectionForDraft("id", "");
    const { id } = createPetDraft({ firebaseUrl: "current" });
    startPetDetectionForDraft(id, "stale");
    await flush();
    expect(detectPetFromImage).not.toHaveBeenCalled();
  });

  it("restart reuses the draft; needs an id", async () => {
    expect(() => restartAddPetPipeline({ file: new Blob(["x"]) })).toThrow("Missing draft id");
    uploadPetImageToFirebase.mockResolvedValue("https://img/3.jpg");
    detectPetFromImage.mockResolvedValue({});
    const { id } = createPetDraft({ uploadStatus: "failed", error: "old" });
    expect(restartAddPetPipeline({ draftId: id, file: new Blob(["x"]) })).toBe(id);
    expect(getPetDraft(id)).toMatchObject({ uploadStatus: "uploading", error: "" });
    await flush();
    await flush();
    expect(getPetDraft(id).uploadStatus).toBe("done");
  });
});
