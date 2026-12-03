import axios from "axios";
import { BaseUrl } from "../../Constants/Url";
import { apiErrorMessage } from "../Api/apiClient";

export const updateService = async (uid, data) => {
  const idToken = localStorage.getItem("idToken");
  const config = {
    headers: {
      token: idToken,
      "Content-Type": "application/json",
    },
  };

  try {
    const response = await axios.put(
      BaseUrl + `/services/${uid}`,
      data,
      config
    );
    return response.data;
  } catch (error) {
    throw new Error(apiErrorMessage(error, "Something went wrong. Please try again."));
  }
};

