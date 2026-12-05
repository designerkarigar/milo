import React, { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { CCard, CCardBody, CCardHeader, CContainer } from "@coreui/react";
import ActivityTable from "../components/Activity/ActivityTable";
import { activityEntityForDetailType } from "../../utils/Functions/Admin/activityApi";
import { FadeLoader } from "react-spinners";
import { toast } from "react-toastify";
import { getVetDetails } from "../../utils/Functions/Vets/getVetDetails";
import getCrecheDetails from "../../utils/Functions/creche/getCrecheDetails";
import getNGODetails from "../../utils/Functions/ngo/getNGODetails";
import getServiceDetails from "../../utils/Functions/services/getServiceDetails";
import VetDetailPage from "./DetailComponents/VetDetailPage";
import CrecheDetailPage from "./DetailComponents/CrecheDetailPage";
import NGODetailPage from "./DetailComponents/NGODetailPage";
import ServiceProviderDetailPage from "./DetailComponents/ServiceProviderDetailPage";
import getPlaceDetails from "../../utils/Functions/places/getPlaceDetails";
import PlaceDetailPage from "./DetailComponents/PlaceDetailPage";

/**
 * Views render `profilePhoto` as an image URL. Reads return it as a photo object ({ url, … }); older records stored a
 * plain URL; some records only flag one of photos[] as the profile photo.
 */
export const withProfilePhoto = (record) => {
  if (!record) return record;
  const { profilePhoto } = record;
  const url =
    (typeof profilePhoto === "string" ? profilePhoto : profilePhoto?.url) ||
    (Array.isArray(record.photos) ? record.photos.find((photo) => photo?.isProfile)?.url : undefined);
  const { profilePhoto: _dropped, ...rest } = record;
  return url ? { ...rest, profilePhoto: url } : rest;
};

/** type → { fetch, View } for /dashboard/DetailPage?type=&uid= */
const DETAIL_TYPES = {
  vets: { fetch: getVetDetails, View: VetDetailPage },
  creches: { fetch: getCrecheDetails, View: CrecheDetailPage },
  ngo: { fetch: getNGODetails, View: NGODetailPage },
  serviceProviders: { fetch: getServiceDetails, View: ServiceProviderDetailPage },
  places: { fetch: getPlaceDetails, View: PlaceDetailPage },
};

const DetailPage = () => {
  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);
  const type = queryParams.get("type");
  const uid = queryParams.get("uid");
  const detail = DETAIL_TYPES[type];
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // `silent`: refresh after an action (verify, save…) — keep the page on screen and swap in the fresh record,
  // instead of reloading the browser page.
  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (!detail) {
        setLoading(false);
        return;
      }
      if (!silent) {
        setLoading(true);
        setLoadError("");
      }
      try {
        const record = await detail.fetch(uid);
        if (!record) throw new Error("Record not found.");
        setData(withProfilePhoto(record));
      } catch (err) {
        // A failed refresh keeps the record on screen; a failed first load explains itself instead of an empty page.
        if (silent) toast.error("Saved, but we couldn't refresh the details. Reload the page to see the latest.");
        else setLoadError(err?.message || "We couldn't load these details.");
      } finally {
        setLoading(false);
      }
    },
    [detail, uid]
  );

  useEffect(() => {
    load();
  }, [load]);

  const reload = useCallback(() => load({ silent: true }), [load]);

  if (loading) {
    return (
      <CContainer
        fluid
        className="d-flex justify-content-center align-items-center"
        style={{ height: "80vh" }}
      >
        <FadeLoader color="#00a3da" />
      </CContainer>
    );
  }

  if (!detail) {
    return (
      <CContainer fluid>
        <p>Invalid type specified</p>
      </CContainer>
    );
  }

  if (loadError) {
    return (
      <CContainer fluid>
        <p className="text-danger" role="alert">
          {loadError}
        </p>
      </CContainer>
    );
  }

  const { View } = detail;
  const activityEntity = activityEntityForDetailType(type);
  return (
    <>
      <View data={data} onChanged={reload} />
      {activityEntity && uid ? (
        <CContainer fluid className="mb-3">
          <CCard>
            <CCardHeader>Activity</CCardHeader>
            <CCardBody>
              <ActivityTable label="Activity on this listing" filters={{ entity: activityEntity, entityReference: uid }} />
            </CCardBody>
          </CCard>
        </CContainer>
      ) : null}
    </>
  );
};

export default DetailPage;
