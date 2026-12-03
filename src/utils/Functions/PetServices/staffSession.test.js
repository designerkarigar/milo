import { act, renderHook, waitFor } from "@testing-library/react";
import { fetchStaffSession, refreshStaffSession, toStaffSession, useStaffSession } from "./staffSession";
import { loggedInUser } from "../Users/loggedInUser";

jest.mock("../Users/loggedInUser", () => ({ loggedInUser: jest.fn() }));

describe("dashboard session", () => {
  beforeEach(() => localStorage.clear());

  it("only admins and agents with a profile are staff", () => {
    expect(toStaffSession({ userName: "a", role: "admin" })).toEqual({ userName: "a", role: "admin", isAdmin: true, isStaff: true });
    expect(toStaffSession({ userName: "b", role: "agent" })).toMatchObject({ isAdmin: false, isStaff: true });
    expect(toStaffSession({ userName: "c" })).toMatchObject({ role: "", isStaff: false });
    expect(toStaffSession({ userName: "Guest", role: "agent" }).isStaff).toBe(false); // no Milo profile
    expect(toStaffSession(null).isStaff).toBe(false);
    // An ops-set customRole on the user record counts, like in the backend.
    expect(toStaffSession({ userName: "d", customRole: "agent" })).toMatchObject({ role: "agent", isStaff: true });
    expect(toStaffSession({ userName: "e", role: "admin", customRole: "agent" }).role).toBe("admin");
  });

  it("one request per sign-in; a new token refetches; the role is stored for the sidebar", async () => {
    loggedInUser.mockResolvedValue({ userName: "a", role: "agent" });
    localStorage.setItem("idToken", "token-1");
    await fetchStaffSession();
    await fetchStaffSession();
    expect(loggedInUser).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("role")).toBe("agent");
    localStorage.setItem("idToken", "token-2");
    await fetchStaffSession();
    expect(loggedInUser).toHaveBeenCalledTimes(2);
  });

  it("refreshStaffSession always refetches (same token)", async () => {
    localStorage.setItem("idToken", "token-r");
    loggedInUser.mockResolvedValue({ userName: "a", role: "agent" });
    await fetchStaffSession();
    loggedInUser.mockResolvedValue({ userName: "a", role: "admin" });
    expect((await refreshStaffSession()).role).toBe("admin");
    expect(loggedInUser).toHaveBeenCalledTimes(2);
  });

  it("no role leaves the stored role untouched (no downgrade to empty)", async () => {
    localStorage.setItem("idToken", "token-n");
    localStorage.setItem("role", "admin");
    loggedInUser.mockResolvedValue({ userName: "u" });
    expect((await fetchStaffSession()).isStaff).toBe(false);
    expect(localStorage.getItem("role")).toBe("admin");
  });

  it("useStaffSession: loading → session; error → reload recovers", async () => {
    localStorage.setItem("idToken", "token-h1");
    loggedInUser.mockResolvedValue({ userName: "a", role: "agent" });
    const { result } = renderHook(() => useStaffSession());
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.session).toMatchObject({ userName: "a", isStaff: true });
    expect(result.current.error).toBe("");

    localStorage.setItem("idToken", "token-h2");
    loggedInUser.mockRejectedValue(new Error("Network Error"));
    const { result: failing } = renderHook(() => useStaffSession());
    await waitFor(() => expect(failing.current.error).toBe("Network Error"));
    expect(failing.current.session).toBeNull();
    loggedInUser.mockResolvedValue({ userName: "a", role: "admin" });
    await act(async () => failing.current.reload());
    expect(failing.current.session).toMatchObject({ isAdmin: true });
    expect(failing.current.error).toBe("");
  });

  it("a failed check is retried on the next call", async () => {
    localStorage.setItem("idToken", "token-3");
    loggedInUser.mockRejectedValueOnce(new Error("Network Error"));
    await expect(fetchStaffSession()).rejects.toThrow("Network Error");
    loggedInUser.mockResolvedValue({ userName: "a", role: "admin" });
    expect((await fetchStaffSession()).isAdmin).toBe(true);
  });
});
