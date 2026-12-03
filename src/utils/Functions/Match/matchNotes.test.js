import { matchNotes, saveMatchNote } from "./matchApi";
import { apiClient } from "../Api/apiClient";

jest.mock("../Api/apiClient", () => ({
  apiClient: { put: jest.fn() },
  apiErrorMessage: (err, fallback) => err?.message || fallback,
  assertOk: jest.fn(),
  responseBody: (response) => response?.data?.response ?? null,
  unwrapList: jest.fn(),
}));
jest.mock("../Pets/getPets", () => ({ getPets: jest.fn() }));
jest.mock("../Pets/getPetById", () => ({ getPetById: jest.fn() }));

describe("match notes", () => {
  it("picks my side's field: requester = initiaterComments, owner = followerComments", async () => {
    apiClient.put.mockResolvedValue({ data: { response: { status: "ok" } } });
    await saveMatchNote("M1", true, "  Rex is calm ");
    expect(apiClient.put).toHaveBeenCalledWith("/match/updateComments", { uid: "M1", initiaterComments: "Rex is calm" });
    await saveMatchNote("M1", false, "Weekend works");
    expect(apiClient.put).toHaveBeenLastCalledWith("/match/updateComments", { uid: "M1", followerComments: "Weekend works" });
  });

  it("refuses empty or too-long notes without calling the API", async () => {
    await expect(saveMatchNote("M1", true, "  ")).rejects.toThrow(/Write a note/);
    await expect(saveMatchNote("M1", true, "a".repeat(501))).rejects.toThrow(/under 500/);
    expect(apiClient.put).not.toHaveBeenCalled();
  });

  it("matchNotes returns mine / theirs from my side", () => {
    const r = { initiaterComments: "from requester", followerComments: "from owner" };
    expect(matchNotes(r, true)).toEqual({ mine: "from requester", theirs: "from owner" });
    expect(matchNotes(r, false)).toEqual({ mine: "from owner", theirs: "from requester" });
  });
});
