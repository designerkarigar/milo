import axios from "axios";
import { BaseUrl } from "../../Constants/Url";
import { apiErrorMessage } from "../Api/apiClient";

const getServiceDetails = async (userName) => {
  const idToken = localStorage.getItem("idToken");
  const config = {
    headers: {
      token: idToken,
    },
  };

  try {
    const userInfo = await axios.get(BaseUrl + `/services/${userName}`, config);
    return userInfo.data.response.record[0];
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Something went wrong. Please try again."));
  }
};

export default getServiceDetails;

