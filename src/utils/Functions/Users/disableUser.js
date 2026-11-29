import { apiClient, apiErrorMessage, assertOk } from "../Api/apiClient";

/** Admin: disable a Cognito user (body `{ username }`). */
export const disableUser = async (cognitoUsername) => {
  try {
    const response = await apiClient.put("/cognitoAdminOperations/disableUser", {
      username: cognitoUsername,
    });
    assertOk(response, "Could not disable user.");
    return response.data;
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Could not disable user."));
  }
};
