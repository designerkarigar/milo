import axios from "axios";
import { handleLostMemberSession } from "./lostMemberSession";
import { ACCOUNT_SUSPENDED_EVENT } from "../Users/accountSuspension";

jest.mock("axios", () => ({ get: jest.fn() }));
jest.mock("aws-amplify", () => ({ Auth: { signOut: jest.fn() } }));
jest.mock("firebase/auth", () => ({ onAuthStateChanged: jest.fn() }));
jest.mock("../../../firebase", () => ({ auth: {} }));

const jwt = (payload) => `h.${btoa(JSON.stringify(payload))}.s`;
const MEMBER_TOKEN = jwt({ iss: "https://securetoken.google.com/milo" });
const COGNITO_TOKEN = jwt({ iss: "https://cognito-idp.ap-south-1.amazonaws.com/pool" });

let announced;
const listen = (e) => announced.push(e.detail);
beforeEach(() => {
  localStorage.clear();
  announced = [];
  axios.get.mockReset();
  window.addEventListener(ACCOUNT_SUSPENDED_EVENT, listen);
});
afterEach(() => window.removeEventListener(ACCOUNT_SUSPENDED_EVENT, listen));

const storeMember = (token = MEMBER_TOKEN) => {
  localStorage.setItem("idToken", token);
  localStorage.setItem("username", "bob-milo-1");
};
const expectCleared = () => {
  expect(localStorage.getItem("idToken")).toBe("0");
  expect(localStorage.getItem("username")).toBe("none");
};

it("does nothing for guests, signed-out markers or a Cognito (admin) session", async () => {
  expect(await handleLostMemberSession()).toBe(false);
  localStorage.setItem("idToken", "0");
  localStorage.setItem("username", "none");
  expect(await handleLostMemberSession()).toBe(false);
  storeMember(COGNITO_TOKEN);
  expect(await handleLostMemberSession()).toBe(false);
  expect(localStorage.getItem("idToken")).toBe(COGNITO_TOKEN);
  expect(axios.get).not.toHaveBeenCalled();
});

it("a suspended member's left-over session is cleared and the suspension is announced", async () => {
  storeMember();
  axios.get.mockResolvedValue({ data: { response: { status: "error", accountSuspended: true, reason: "Spam" } } });
  expect(await handleLostMemberSession()).toBe(true);
  expect(axios.get).toHaveBeenCalledWith(expect.stringMatching(/\/loggedInUser$/), { headers: { token: MEMBER_TOKEN } });
  expectCleared();
  expect(announced).toEqual([{ reason: "Spam" }]);
});

it("a suspended /loggedInUser record is announced too", async () => {
  storeMember();
  axios.get.mockResolvedValue({ data: { response: { status: "ok", record: { suspended: true, suspension: { reason: "Scam" } } } } });
  await handleLostMemberSession();
  expect(announced).toEqual([{ reason: "Scam" }]);
});

it("any other ending (active account, expired token, offline) just clears the session", async () => {
  storeMember();
  axios.get.mockResolvedValueOnce({ data: { response: { status: "ok", record: { userName: "bob-milo-1" } } } });
  expect(await handleLostMemberSession()).toBe(true);
  expectCleared();
  storeMember();
  axios.get.mockRejectedValueOnce(new Error("401"));
  expect(await handleLostMemberSession()).toBe(true);
  expectCleared();
  expect(announced).toEqual([]);
});
