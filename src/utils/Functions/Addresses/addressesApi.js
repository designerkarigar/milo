import { apiClient, apiErrorMessage, assertOk, unwrapList } from "../Api/apiClient";
import { cleanLocation } from "../Users/profileApi";

/**
 * The signed-in user's saved addresses. Each is keyed by its `name` (unique per user; the backend sets
 * the owner from the session), so the name can't be changed — rename = delete + add.
 * Lost-pet alerts reach users whose address city/state/country match the report.
 */

const write = async (request, fallbackMessage) => {
  try {
    const response = await request();
    assertOk(response, fallbackMessage);
    return response;
  } catch (err) {
    throw new Error(apiErrorMessage(err, fallbackMessage));
  }
};

/** An empty list comes back as status:error "No records found" — returned as []. */
export const fetchMyAddresses = async () => {
  const response = await apiClient.get("/addresses", { params: { pageSize: 50 } });
  return unwrapList(response).filter((address) => address && address.name);
};

export const addAddress = ({ name, location }) =>
  write(() => apiClient.post("/addresses", { name: String(name || "").trim(), location: cleanLocation(location) }), "We couldn't save this address.");

/** Only the location changes; the name identifies the address. */
export const updateAddress = (name, location) =>
  write(() => apiClient.put(`/addresses/${encodeURIComponent(name)}`, { location: cleanLocation(location) }), "We couldn't update this address.");

export const deleteAddress = (name) =>
  write(() => apiClient.delete(`/addresses/${encodeURIComponent(name)}`), "We couldn't delete this address.");
