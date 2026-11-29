import axios from "axios";
import { BaseUrl } from "../../Constants/Url";
import { getAuthToken } from "./getAuthToken";

export const detectPetFromImage = async (url) => {
  const endpoint = `${BaseUrl}/aiOperations/petDetection`;
  console.log("[detectPetFromImage] start", {
    url,
    endpoint,
    baseUrl: BaseUrl,
    nodeEnv: process.env.NODE_ENV,
  });

  const token = await getAuthToken();
  if (!token) {
    console.error("[detectPetFromImage] no auth token");
    throw new Error("No authentication token available");
  }
  console.log("[detectPetFromImage] auth token present", {
    tokenPrefix: `${String(token).slice(0, 12)}…`,
  });

  try {
    const response = await axios.put(
      endpoint,
      { url },
      {
        headers: {
          token,
        },
      }
    );

    const record = response?.data?.response?.record || null;
    console.log("[detectPetFromImage] success", {
      httpStatus: response?.status,
      apiStatus: response?.data?.response?.status,
      message: response?.data?.response?.message,
      record,
      rawData: response?.data,
    });

    return record;
  } catch (error) {
    console.error("[detectPetFromImage] failed", {
      message: error?.message,
      httpStatus: error?.response?.status,
      responseData: error?.response?.data,
      url,
      endpoint,
    });
    throw error;
  }
};
