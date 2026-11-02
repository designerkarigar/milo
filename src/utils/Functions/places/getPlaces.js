import axios from "axios";
import { BaseUrl } from "../../Constants/Url";

/** Admin view of every venue in every status (GET /managePlaces/list). */
export const getPlaces = async () => {
  const idToken = localStorage.getItem("idToken");
  const config = {
    headers: {
      token: idToken,
    },
  };

  try {
    const res = await axios.get(BaseUrl + "/managePlaces/list", config);
    const body = res.data?.response ?? res.data;
    if (body?.status === "error") {
      throw new Error(body.message || "Could not fetch places.");
    }
    const records = Array.isArray(body?.record) ? body.record : [];

    return records.map((data) => ({
      name: data.name || "N/A",
      placeType: data.placeType || "N/A",
      status: data.status || "N/A",
      verified: (data.status === "PUBLISHED").toString(),
      petPolicy: data.petPolicy || "N/A",
      location: data.location?.city || data.city || "N/A",
      mobile: data.contact?.phone || "N/A",
      submittedBy: data.submittedBy || "N/A",
      source: data.source || "N/A",
      uid: data.uid || "N/A",
      crdt: data.createdAt,
    }));
  } catch (err) {
    throw new Error(err.message || err);
  }
};
