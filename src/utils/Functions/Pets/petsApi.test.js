import { buildPetUpdatePayload, deletePet, isPetOwner, updatePetDetails } from "./petsApi";
import { apiClient } from "../Api/apiClient";
import { errorResponse, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
});

it("payload: whitelisted fields only, trimmed, adoption flag boolean", () => {
  expect(buildPetUpdatePayload({ name: " Bruno ", avgMass: 12, availableForAdoption: "yes", uid: "p1", userName: "evil", verified: true, photos: [] }))
    .toEqual({ name: "Bruno", avgMass: 12, availableForAdoption: true });
  expect(buildPetUpdatePayload()).toEqual({});
});

it("update: PUT with the whitelist, returns the saved record; needs an id", async () => {
  await expect(updatePetDetails(" ", { name: "x" })).rejects.toThrow("Missing pet id");
  apiClient.put.mockResolvedValue(okResponse([{ uid: "p 1", name: "B" }]));
  await expect(updatePetDetails("p 1", { name: "B", userName: "evil" })).resolves.toEqual({ uid: "p 1", name: "B" });
  expect(apiClient.put).toHaveBeenCalledWith("/pets/p%201", { name: "B" });
  apiClient.put.mockResolvedValue(errorResponse("Not your pet"));
  await expect(updatePetDetails("p1", {})).rejects.toThrow("Not your pet");
});

it("delete: owner-only errors surface", async () => {
  apiClient.delete.mockResolvedValueOnce(okResponse(null));
  await deletePet("p1");
  expect(apiClient.delete).toHaveBeenCalledWith("/pets/p1");
  apiClient.delete.mockResolvedValueOnce(errorResponse(""));
  await expect(deletePet("p1")).rejects.toThrow("We couldn't delete this pet.");
  await expect(deletePet()).rejects.toThrow("Missing pet id");
});

it("ownership compares the stored userName", () => {
  expect(isPetOwner({ userName: "me" }, "me")).toBe(true);
  expect(isPetOwner({ userName: "other" }, "me")).toBe(false);
  expect(isPetOwner({ userName: "none" }, "none")).toBe(false);
  expect(isPetOwner(null, "me")).toBe(false);
  expect(isPetOwner({ userName: "me" })).toBe(false);
  localStorage.setItem("username", "me");
  expect(isPetOwner({ userName: "me" })).toBe(true);
});
