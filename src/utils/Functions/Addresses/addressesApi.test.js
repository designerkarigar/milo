import { addAddress, deleteAddress, fetchMyAddresses, updateAddress } from "./addressesApi";
import { apiClient } from "../Api/apiClient";
import { cleanLocation } from "../Users/profileApi";
import { errorResponse, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../Users/profileApi", () => ({ cleanLocation: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
  cleanLocation.mockImplementation((l) => ({ cleaned: l }));
});

it("lists named addresses; 'no records' is empty", async () => {
  apiClient.get.mockResolvedValueOnce(okResponse([{ name: "Home" }, { location: {} }, null]));
  await expect(fetchMyAddresses()).resolves.toEqual([{ name: "Home" }]);
  expect(apiClient.get).toHaveBeenCalledWith("/addresses", { params: { pageSize: 50 } });
  apiClient.get.mockResolvedValueOnce(errorResponse("No records found"));
  await expect(fetchMyAddresses()).resolves.toEqual([]);
});

it("add trims the name and cleans the location; update/delete key by encoded name", async () => {
  apiClient.post.mockResolvedValue(okResponse(null));
  apiClient.put.mockResolvedValue(okResponse(null));
  apiClient.delete.mockResolvedValue(okResponse(null));
  await addAddress({ name: " Home ", location: { city: "Pune" } });
  expect(apiClient.post).toHaveBeenCalledWith("/addresses", { name: "Home", location: { cleaned: { city: "Pune" } } });
  await addAddress({ location: null });
  expect(apiClient.post.mock.calls[1][1].name).toBe("");
  await updateAddress("My home", { city: "Goa" });
  expect(apiClient.put).toHaveBeenCalledWith("/addresses/My%20home", { location: { cleaned: { city: "Goa" } } });
  await deleteAddress("My home");
  expect(apiClient.delete).toHaveBeenCalledWith("/addresses/My%20home");
});

it("write errors surface", async () => {
  apiClient.post.mockResolvedValue(errorResponse("Address already exists"));
  await expect(addAddress({ name: "Home" })).rejects.toThrow("Address already exists");
  apiClient.put.mockResolvedValue(errorResponse(""));
  await expect(updateAddress("Home", {})).rejects.toThrow("We couldn't update this address.");
  apiClient.delete.mockResolvedValue(errorResponse(""));
  await expect(deleteAddress("Home")).rejects.toThrow("We couldn't delete this address.");
});
