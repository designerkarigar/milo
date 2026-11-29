import { apiClient, apiErrorMessage, assertOk } from "../Api/apiClient";

/** Admin: re-enable a Cognito user (body `{ username }`). */
export const enableUser = async (cognitoUsername) => {
  try {
    const response = await apiClient.put("/cognitoAdminOperations/enableUser", {
      username: cognitoUsername,
    });
    assertOk(response, "Could not enable user.");
    return response.data;
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Could not enable user."));
  }
};
