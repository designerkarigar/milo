import { fetchCollectionPage } from "../Api/fetchCollectionPage";
import { apiErrorMessage } from "../Api/apiClient";

const toServiceRow = (data) => ({
  // Service providers can carry different name fields
  name: data.name || data.fullName || data.businessName || "N/A",
  mobile: data.mobile || data.phoneNumber || "N/A",
  location: data.location?.city || "N/A",
  serviceType: data.serviceType || "N/A",
  uid: data.uid || "N/A",
  verified: data.verified?.toString() || "false",
  userName: data.userName || "N/A",
  crdt: data.crdt,
});

/** Admin: one page of service providers (any verification status; the admin's own are on page 0), mapped for the grid. */
export const getServicesPage = async (pageNo = 0, pageSize = 50) => {
  try {
    const { items, hasMore } = await fetchCollectionPage("/services", { pageNo, pageSize });
    return { items: items.map(toServiceRow), hasMore };
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Something went wrong. Please try again."));
  }
};
