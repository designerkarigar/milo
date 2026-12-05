import { apiClient } from "../Api/apiClient";
import { SUSPENSION_REASON_MAX, setUserSuspended, suspensionOutcomeMessage } from "./userSuspensionApi";

jest.mock("../Api/apiClient", () => ({
  ...jest.requireActual("../Api/apiResponse"),
  apiClient: { put: jest.fn() },
}));

const ok = (record) => ({ data: { response: { status: "ok", message: "Account suspended.", record } } });

it("suspends with a trimmed reason and returns the server's record", async () => {
  apiClient.put.mockResolvedValue(ok({ userName: "bob", suspended: true, signInBlocked: true }));
  await expect(setUserSuspended("bob", true, "  Scam  ")).resolves.toEqual({ userName: "bob", suspended: true, signInBlocked: true });
  expect(apiClient.put).toHaveBeenCalledWith("/admin/suspendUser", null, { params: { userName: "bob", suspended: "true", reason: "Scam" } });
});

it("lifting sends no reason", async () => {
  apiClient.put.mockResolvedValue(ok({ userName: "bob", suspended: false, signInBlocked: false }));
  await setUserSuspended("bob", false, "ignored");
  expect(apiClient.put).toHaveBeenCalledWith("/admin/suspendUser", null, { params: { userName: "bob", suspended: "false" } });
});

it("checks the reason before calling the API", async () => {
  await expect(setUserSuspended("bob", true, "   ")).rejects.toThrow("Add a reason for the suspension.");
  await expect(setUserSuspended("bob", true, "x".repeat(SUSPENSION_REASON_MAX + 1))).rejects.toThrow("Keep the reason under 500 characters.");
  expect(apiClient.put).not.toHaveBeenCalled();
});

it("a refusal (200 with status error, or an HTTP error) throws the server's message", async () => {
  apiClient.put.mockResolvedValueOnce({ data: { response: { status: "error", message: "Admin accounts can't be suspended." } } });
  await expect(setUserSuspended("adm", true, "r")).rejects.toThrow("Admin accounts can't be suspended.");
  apiClient.put.mockRejectedValueOnce({ response: { data: { message: "Forbidden" } } });
  await expect(setUserSuspended("bob", false)).rejects.toThrow("Forbidden");
  apiClient.put.mockRejectedValueOnce({});
  await expect(setUserSuspended("bob", false)).rejects.toThrow("We couldn't lift the suspension.");
});

it("outcome messages flag a Firebase block that didn't apply", () => {
  expect(suspensionOutcomeMessage({ suspended: true, signInBlocked: true })).toBe("Account suspended and signed out everywhere.");
  expect(suspensionOutcomeMessage({ suspended: true, signInBlocked: false })).toMatch(/couldn't be blocked/);
  expect(suspensionOutcomeMessage({ suspended: false })).toBe("Suspension lifted. They can sign in again.");
});
