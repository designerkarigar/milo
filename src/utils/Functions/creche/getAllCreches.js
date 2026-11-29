import { fetchEntireCollection } from "../Api/fetchEntireCollection";

/** Admin: every creche listing, any verification status, including the admin's own listings. */
export const getAllCreches = async () => {
  try {
    return await fetchEntireCollection("/creches");
  } catch (err) {
    throw new Error(err);
  }
};
