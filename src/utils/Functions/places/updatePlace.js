import axios from "axios";
import { BaseUrl } from "../../Constants/Url";

/** PUT /managePlaces/update — the uid travels in the body, not the path. */
export const updatePlace = async (uid, data) => {
  const idToken = localStorage.getItem("idToken");
  const config = {
    headers: {
      token: idToken,
      "Content-Type": "application/json",
    },
  };

  let response;
  try {
    response = await axios.put(
      BaseUrl + "/managePlaces/update",
      { ...data, uid },
      config
    );
  } catch (error) {
    throw new Error(error.message || error);
  }

  // Validation failures come back as HTTP 200 with status "error".
  const body = response.data?.response ?? response.data;
  if (body?.status === "error") {
    const extra = body.allowedStatuses || body.allowedPetAmenities || body.restrictedFields;
    throw new Error(
      (body.message || "Could not update place.") +
        (extra ? ` (${[].concat(extra).join(", ")})` : "")
    );
  }
  return body;
};
