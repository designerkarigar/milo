import { fetchCollectionPage } from "../Api/fetchCollectionPage";
import { apiErrorMessage } from "../Api/apiClient";

const toNgoRow = (data) => {
  const availableHours = data.availableHours && data.availableHours.length > 0
    ? data.availableHours.map((timeSlot) => `${timeSlot.from} - ${timeSlot.to}`).join(", ")
    : "Not Known";
  const daysOfOperation = data.daysOfOperation && data.daysOfOperation.length > 0 ? data.daysOfOperation.join(", ") : "Not Known";
  return {
    name: data.organizationName || "N/A",
    mobile: data.mobile || "N/A",
    location: data.location?.city || "N/A",
    availableHours,
    daysOfOperation,
    uid: data.uid || "N/A",
    verified: data.verified?.toString() || "false",
    userName: data.userName || "N/A",
    crdt: data.crdt,
  };
};

/** Admin: one page of NGOs (any verification status; the admin's own are on page 0), mapped for the grid. */
export const getNGOsPage = async (pageNo = 0, pageSize = 50) => {
  try {
    const { items, hasMore } = await fetchCollectionPage("/ngo", { pageNo, pageSize });
    return { items: items.map(toNgoRow), hasMore };
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Something went wrong. Please try again."));
  }
};
