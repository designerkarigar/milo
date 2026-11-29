import { fetchEntireCollection } from "../Api/fetchEntireCollection";

/** Admin: every vet listing, any verification status, including the admin's own listings. */
export const getAllVets = async () => {
  try {
    return await fetchEntireCollection("/vets");
  } catch (err) {
    throw new Error(err);
  }
};
