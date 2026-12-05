import { updateUserVerification } from "./updateUserVerification";
import { apiClient } from "../Api/apiClient";
import { errorResponse, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());

beforeEach(() => jest.clearAllMocks());

it.each([
  ["vets", "/admin/verify/vets", "uid"],
  ["creches", "/admin/verify/creches", "uid"],
  ["serviceProviders", "/admin/verify/services", "uid"],
  ["ngo", "/admin/verify/ngo", "uid"],
  ["user", "/admin/verify/user", "userName"],
])("%s → PUT %s by %s", async (type, path, idParam) => {
  apiClient.put.mockResolvedValue(okResponse(null));
  await updateUserVerification(type, "id 1", false);
  expect(apiClient.put).toHaveBeenCalledWith(path, null, { params: { [idParam]: "id 1", verified: "false" } });
});

it("a refusal throws instead of passing for success (the old fetch call never checked)", async () => {
  apiClient.put.mockResolvedValueOnce(errorResponse("Only admins can verify."));
  await expect(updateUserVerification("vets", "v1", true)).rejects.toThrow("Only admins can verify.");
  apiClient.put.mockRejectedValueOnce({ response: { status: 403, data: { message: "Forbidden" } } });
  await expect(updateUserVerification("ngo", "n1", true)).rejects.toThrow("Forbidden");
  await expect(updateUserVerification("pets", "p1", true)).rejects.toThrow("Unknown verification type: pets");
});
