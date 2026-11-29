import { apiClient, apiErrorMessage, assertOk } from "../Api/apiClient";

/** Admin: delete a Cognito user (query `?username=`). */
export const deleteUser = async (cognitoUserName) => {
  try {
    const response = await apiClient.delete("/cognitoAdminOperations/deleteUser", {
      params: { username: cognitoUserName },
    });
    assertOk(response, "Could not delete user.");
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Could not delete user."));
  }
};
