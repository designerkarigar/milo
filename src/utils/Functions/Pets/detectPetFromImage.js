import { apiClient, unwrapRecord } from "../Api/apiClient";

export const detectPetFromImage = async (url) => {
  try {
    const response = await apiClient.put("/aiOperations/petDetection", { url });
    return unwrapRecord(response);
  } catch (error) {
    // Kept from the AI-detection debugging (cd7451a); no token or raw payload in the console.
    console.error("[detectPetFromImage] failed", {
      message: error?.message,
      httpStatus: error?.response?.status,
      apiMessage: error?.response?.data?.response?.message ?? error?.response?.data?.message,
    });
    throw error;
  }
};
