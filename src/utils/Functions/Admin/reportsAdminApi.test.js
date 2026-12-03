import { categoryLabel, fetchAllReports, groupReportsByUser, statusOf, triageReport } from "./reportsAdminApi";
import { apiClient } from "../Api/apiClient";
import { fetchEntireCollection } from "../Api/fetchEntireCollection";
import { errorResponse, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../Api/fetchEntireCollection", () => ({ fetchEntireCollection: jest.fn() }));
jest.mock("../Users/reportUserApi", () => ({ REPORT_CATEGORIES: [{ value: "SPAM", label: "Spam" }] }));

beforeEach(() => jest.clearAllMocks());

it("labels and status defaults", () => {
  expect(categoryLabel("SPAM")).toBe("Spam");
  expect(categoryLabel("OTHER")).toBe("OTHER");
  expect(categoryLabel()).toBe("—");
  expect(statusOf({ status: "ACTIONED" })).toBe("ACTIONED");
  expect(statusOf({ status: "WEIRD" })).toBe("OPEN");
  expect(statusOf(null)).toBe("OPEN");
});

it("fetchAllReports keeps only reports with uid and a reported user", async () => {
  fetchEntireCollection.mockResolvedValue([{ uid: "r1", toUserName: "bob" }, { uid: "r2" }, { toUserName: "x" }, null]);
  await expect(fetchAllReports()).resolves.toEqual([{ uid: "r1", toUserName: "bob" }]);
  expect(fetchEntireCollection).toHaveBeenCalledWith("/reportUser");
});

it("groups by reported user: open first, then count, then latest", () => {
  const reports = [
    { uid: "1", toUserName: "closed-many", status: "DISMISSED", reportedAt: 50, category: "SPAM" },
    { uid: "2", toUserName: "closed-many", status: "ACTIONED", reportedAt: 60, category: "SPAM" },
    { uid: "3", toUserName: "open-old", reportedAt: 10, category: "ABUSE" },
    { uid: "4", toUserName: "open-new", reportedAt: 20, category: "SPAM" },
    { uid: "5", toUserName: "closed-one", status: "DISMISSED", reportedAt: 99 },
  ];
  const groups = groupReportsByUser(reports);
  expect(groups.map((g) => g.userName)).toEqual(["open-new", "open-old", "closed-many", "closed-one"]);
  expect(groups[2]).toMatchObject({ open: 0, total: 2, categories: { SPAM: 2 }, latestAt: 60 });
  expect(groups[2].reports.map((r) => r.uid)).toEqual(["2", "1"]);
  expect(groupReportsByUser()).toEqual([]);
});

describe("triageReport", () => {
  it("only known statuses; trims the note", async () => {
    await expect(triageReport("r1", { status: "DELETED" })).rejects.toThrow("Unknown status.");
    expect(apiClient.put).not.toHaveBeenCalled();
    apiClient.put.mockResolvedValue(okResponse(null));
    await triageReport("r 1", { status: "ACTIONED", adminNote: " warned " });
    expect(apiClient.put).toHaveBeenCalledWith("/reportUser/r%201", { status: "ACTIONED", adminNote: "warned" });
    await triageReport("r1", { status: "DISMISSED" });
    expect(apiClient.put).toHaveBeenLastCalledWith("/reportUser/r1", { status: "DISMISSED", adminNote: "" });
  });

  it("surfaces errors", async () => {
    apiClient.put.mockResolvedValue(errorResponse(""));
    await expect(triageReport("r1", { status: "OPEN" })).rejects.toThrow("We couldn't update this report.");
  });
});
