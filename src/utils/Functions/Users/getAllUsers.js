import { fetchCollectionPage } from "../Api/fetchCollectionPage";
import { apiErrorMessage } from "../Api/apiClient";

const hasEntries = (value) => Array.isArray(value) && value.length > 0;

const userTypeOf = (data) => {
  const types = [];
  if (hasEntries(data.vets)) types.push("Vet");
  if (hasEntries(data.creches)) types.push("Creche");
  if (hasEntries(data.ngo)) types.push("NGO");
  if (hasEntries(data.activists)) types.push("Activist");
  return types.length ? types.join(" ") : "User";
};

const toUserRow = (data) => ({
  name: `${data.firstName || ""} ${data.lastName || ""}`.trim() || "N/A",
  type: userTypeOf(data),
  mobile: data.mobile || "N/A",
  email: data.email || "N/A",
  location: data.location?.city || "N/A",
  uid: data.uid || data.userName || "N/A",
  verified: data.verified?.toString() || "false",
  userName: data.userName || "N/A",
  crdt: data.crdt,
});

/** Admin: one page of user accounts (the admin's own on page 0), mapped for the grid. Users are keyed by userName. */
export const getUsersPage = async (pageNo = 0, pageSize = 50) => {
  try {
    const { items, hasMore } = await fetchCollectionPage("/user", { pageNo, pageSize, keyOf: (record) => record?.userName || record?.uid });
    return { items: items.map(toUserRow), hasMore };
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Something went wrong. Please try again."));
  }
};
