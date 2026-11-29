import { apiClient, unwrapRecord } from "../Api/apiClient";

export const detectPetFromImage = async (url) => {
  const response = await apiClient.put("/aiOperations/petDetection", { url });
  return unwrapRecord(response);
};
