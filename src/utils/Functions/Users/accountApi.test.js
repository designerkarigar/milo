import { DELETE_CONFIRMATION_WORD, deleteMyAccount } from "./accountApi";
import { apiClient } from "../Api/apiClient";
import { deleteUser } from "firebase/auth";
import { auth } from "../../../firebase";
import { errorResponse, httpError, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());
jest.mock("firebase/auth", () => ({ deleteUser: jest.fn() }));
jest.mock("../../../firebase", () => ({ auth: { currentUser: null } }));

beforeEach(() => {
  jest.clearAllMocks();
  auth.currentUser = null;
});

it("deletes Milo data first, then the Firebase login", async () => {
  apiClient.delete.mockResolvedValue(okResponse(null));
  auth.currentUser = { uid: "f1" };
  deleteUser.mockResolvedValue();
  await expect(deleteMyAccount()).resolves.toEqual({ loginDeleted: true });
  expect(apiClient.delete).toHaveBeenCalledWith("/user");
  expect(deleteUser).toHaveBeenCalledWith({ uid: "f1" });
});

it("no Firebase session or requires-recent-login: data gone, login kept", async () => {
  apiClient.delete.mockResolvedValue(okResponse(null));
  await expect(deleteMyAccount()).resolves.toEqual({ loginDeleted: false });
  auth.currentUser = { uid: "f1" };
  deleteUser.mockRejectedValue(Object.assign(new Error("x"), { code: "auth/requires-recent-login" }));
  await expect(deleteMyAccount()).resolves.toEqual({ loginDeleted: false });
});

it("a failed backend delete never deletes the login", async () => {
  auth.currentUser = { uid: "f1" };
  apiClient.delete.mockResolvedValueOnce(errorResponse(""));
  await expect(deleteMyAccount()).rejects.toThrow("We couldn't delete your account.");
  apiClient.delete.mockRejectedValueOnce(httpError(500, { message: "DB down" }));
  await expect(deleteMyAccount()).rejects.toThrow("DB down");
  expect(deleteUser).not.toHaveBeenCalled();
  expect(DELETE_CONFIRMATION_WORD).toBe("DELETE");
});
