import { deleteUser } from "firebase/auth";
import { apiClient, apiErrorMessage, assertOk } from "../Api/apiClient";
import { auth } from "../../../firebase";

/**
 * Permanently deletes the signed-in user's Milo account: DELETE /user removes the user record and the backend
 * cascades through everything they own (pets, reports, addresses, bookings, likes, summaries…).
 * Then the Firebase login is deleted too. Firebase only allows that shortly after sign-in; when it refuses
 * (`auth/requires-recent-login`) the Milo data is already gone, so the caller just signs out.
 *
 * @returns {{ loginDeleted: boolean }}
 */
export async function deleteMyAccount() {
  try {
    const response = await apiClient.delete("/user");
    assertOk(response, "We couldn't delete your account.");
  } catch (err) {
    throw new Error(apiErrorMessage(err, "We couldn't delete your account."));
  }

  const firebaseUser = auth.currentUser;
  if (!firebaseUser) return { loginDeleted: false };
  try {
    await deleteUser(firebaseUser);
    return { loginDeleted: true };
  } catch {
    // Usually auth/requires-recent-login. The account data is deleted; the empty login is harmless.
    return { loginDeleted: false };
  }
}

/** The user must type this exact word to enable the delete button. */
export const DELETE_CONFIRMATION_WORD = "DELETE";
