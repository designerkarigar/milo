import axios from "axios";
import { BaseUrl } from "../../Constants/Url";

const firstRecord = (data) => {
  const body = data?.response ?? data;
  const record = body?.record;
  if (Array.isArray(record)) return record[0];
  return record || null;
};

const getPlaceDetails = async (uid) => {
  const idToken = localStorage.getItem("idToken");
  const config = {
    headers: {
      token: idToken,
    },
  };

  try {
    const res = await axios.get(
      BaseUrl + `/places/${encodeURIComponent(uid)}`,
      config
    );
    const place = firstRecord(res.data);
    if (place && place.uid) return place;
  } catch (err) {
    console.warn("GET /places/{uid} failed, falling back to managePlaces/list", err);
  }

  // The public read may hide DRAFT/CLOSED venues; the admin list returns every status.
  const res = await axios.get(BaseUrl + "/managePlaces/list", config);
  const body = res.data?.response ?? res.data;
  const records = Array.isArray(body?.record) ? body.record : [];
  const place = records.find((p) => p.uid === uid);
  if (!place) throw new Error("Place not found");
  return place;
};

export default getPlaceDetails;
