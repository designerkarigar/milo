import {
  SetValueInLocalStorage,
  Zero,
  key,
} from "../Others/Setter_GetterLocalStorage";
const { Auth } = require("aws-amplify");

/** Resets the web app's session keys to their signed-out markers. */
export const clearLocalSession = () => {
  localStorage.setItem("idToken", "0");
  SetValueInLocalStorage(key, Zero);
  localStorage.setItem("username", "none");
  localStorage.setItem("role", "");
};

export const _Logout = async () => {
  try {
    await Auth.signOut();
    clearLocalSession();
  } catch (error) {
    throw new Error("Error Signing Out");
  }
};
