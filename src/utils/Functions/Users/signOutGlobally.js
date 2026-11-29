import { apiClient, apiErrorMessage, assertOk } from "../Api/apiClient";

/** Admin: revoke all sessions of a Cognito user (GET `?username=` — the backend accepts GET only). */
export const signOutUserGlobally = async (cognitoUsername) => {
  try {
    const response = await apiClient.get("/cognitoAdminOperations/signoutUserGlobally", {
      params: { username: cognitoUsername },
    });
    assertOk(response, "Could not sign the user out.");
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Could not sign the user out."));
  }
};
