import { apiClient, unwrapRecord } from "../Api/apiClient";

/** Upsert device details for the current user (PUT /userOperations/updateDeviceDetails). */
export async function updateDeviceDetails(payload) {
  const response = await apiClient.put("/userOperations/updateDeviceDetails", payload);
  return unwrapRecord(response);
}
