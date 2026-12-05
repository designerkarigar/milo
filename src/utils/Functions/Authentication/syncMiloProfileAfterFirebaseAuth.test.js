import axios from "axios";
import { buildRegisterPayloadFromFirebaseUser, syncMiloProfileAfterFirebaseAuth } from "./syncMiloProfileAfterFirebaseAuth";
import { BaseUrl } from "../../Constants/Url";
import { isValid } from "../Others/isValid";
import { SetValueInLocalStorage } from "../Others/Setter_GetterLocalStorage";

jest.mock("axios", () => ({ get: jest.fn(), post: jest.fn(), isAxiosError: (e) => Boolean(e?.isAxiosError) }));
jest.mock("../Others/isValid", () => ({ isValid: jest.fn() }));
jest.mock("../Others/Setter_GetterLocalStorage", () => ({ SetValueInLocalStorage: jest.fn(), Union: "UNION" }));

const firebaseUser = (over = {}) => ({ getIdToken: jest.fn().mockResolvedValue("id-token"), displayName: "Asha Rao Kulkarni", email: "asha@x.com", phoneNumber: "+9199", ...over });
const record = (r) => ({ data: { response: { record: r } } });
const axiosError = (status, data, message = "Request failed") => Object.assign(new Error(message), { isAxiosError: true, response: { status, data } });

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
});

describe("register payload", () => {
  it("splits the display name on the first space", () => {
    expect(buildRegisterPayloadFromFirebaseUser(firebaseUser())).toEqual({ firstName: "Asha", lastName: "Rao Kulkarni", email: "asha@x.com", mobile: "+9199" });
    expect(buildRegisterPayloadFromFirebaseUser({ displayName: "Mono" })).toEqual({ firstName: "Mono", lastName: "", email: "", mobile: "" });
  });

  it("falls back to the email local part, then 'User'", () => {
    expect(buildRegisterPayloadFromFirebaseUser({ displayName: "  ", email: "bob@x.com" }).firstName).toBe("bob");
    expect(buildRegisterPayloadFromFirebaseUser({ phoneNumber: "+91" })).toEqual({ firstName: "User", lastName: "", email: "", mobile: "+91" });
    expect(buildRegisterPayloadFromFirebaseUser(null).firstName).toBe("User");
  });
});

describe("sync after Firebase sign-in", () => {
  it("needs a Firebase user", async () => {
    await expect(syncMiloProfileAfterFirebaseAuth(null)).rejects.toThrow("No Firebase user");
  });

  it("existing account: stores token, userName and role", async () => {
    axios.get.mockResolvedValue(record({ userName: "asha", role: 0 }));
    const user = firebaseUser();
    await expect(syncMiloProfileAfterFirebaseAuth(user)).resolves.toEqual({ userName: "asha", role: 0 });
    expect(user.getIdToken).toHaveBeenCalledWith(true);
    expect(axios.get).toHaveBeenCalledWith(`${BaseUrl}/loggedInUser`, { headers: { token: "id-token" } });
    expect(axios.post).not.toHaveBeenCalled();
    expect(localStorage.getItem("idToken")).toBe("id-token");
    expect(localStorage.getItem("username")).toBe("asha");
    expect(localStorage.getItem("role")).toBe("0");
    expect(SetValueInLocalStorage).toHaveBeenCalledWith("token", "UNION");
    expect(isValid).toHaveBeenCalled();
  });

  it("a suspended account is announced (the app shows the suspension notice)", async () => {
    const heard = jest.fn();
    window.addEventListener("milo:account-suspended", heard);
    axios.get.mockResolvedValueOnce(record({ userName: "asha" })).mockResolvedValueOnce(record({ userName: "asha", suspended: true, suspension: { reason: "Spam" } }));
    await syncMiloProfileAfterFirebaseAuth(firebaseUser());
    expect(heard).not.toHaveBeenCalled();
    await syncMiloProfileAfterFirebaseAuth(firebaseUser());
    expect(heard).toHaveBeenCalledTimes(1);
    expect(heard.mock.calls[0][0].detail).toEqual({ reason: "Spam" });
    window.removeEventListener("milo:account-suspended", heard);
  });

  it("Guest: registers, then reloads the account", async () => {
    axios.get.mockResolvedValueOnce(record({ userName: "Guest" })).mockResolvedValueOnce(record({ userName: "asha@x.com" }));
    axios.post.mockResolvedValue({ data: {} });
    await expect(syncMiloProfileAfterFirebaseAuth(firebaseUser())).resolves.toEqual({ userName: "asha@x.com" });
    expect(axios.post).toHaveBeenCalledWith(`${BaseUrl}/user`, { firstName: "Asha", lastName: "Rao Kulkarni", email: "asha@x.com", mobile: "+9199" }, expect.objectContaining({ headers: expect.objectContaining({ token: "id-token" }) }));
    expect(localStorage.getItem("username")).toBe("asha@x.com");
    expect(localStorage.getItem("role")).toBeNull();
  });

  it("missing records fail clearly", async () => {
    axios.get.mockResolvedValueOnce({ data: {} });
    await expect(syncMiloProfileAfterFirebaseAuth(firebaseUser())).rejects.toThrow("Unable to load account from server.");
    axios.get.mockResolvedValueOnce(record({ userName: "Guest" })).mockResolvedValueOnce(record(null));
    axios.post.mockResolvedValue({});
    await expect(syncMiloProfileAfterFirebaseAuth(firebaseUser())).rejects.toThrow("Unable to load account after registration.");
    expect(isValid).not.toHaveBeenCalled();
  });

  it("HTTP errors use the server's message (string, message, error) or a fallback", async () => {
    axios.get.mockRejectedValueOnce(axiosError(401, "Token expired"));
    await expect(syncMiloProfileAfterFirebaseAuth(firebaseUser())).rejects.toThrow("Token expired");
    axios.get.mockResolvedValueOnce(record({ userName: "Guest" }));
    axios.post.mockRejectedValueOnce(axiosError(400, { message: "Email taken" }));
    await expect(syncMiloProfileAfterFirebaseAuth(firebaseUser())).rejects.toThrow("Email taken");
    axios.get.mockRejectedValueOnce(axiosError(500, { error: "boom" }));
    await expect(syncMiloProfileAfterFirebaseAuth(firebaseUser())).rejects.toThrow("boom");
    axios.get.mockRejectedValueOnce(axiosError(500, {}, ""));
    await expect(syncMiloProfileAfterFirebaseAuth(firebaseUser())).rejects.toThrow("Could not sync your account with the server.");
    axios.get.mockRejectedValueOnce(new Error("plain"));
    await expect(syncMiloProfileAfterFirebaseAuth(firebaseUser())).rejects.toThrow("plain");
  });
});
