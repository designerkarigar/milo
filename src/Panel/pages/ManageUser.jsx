import React, { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { getUserInfo } from "../../utils/Functions/Users/getUserInfo";
import { updateUserVerification } from "../../utils/Functions/Users/updateUserVerification";
import { useNavigate, useLocation } from "react-router-dom";
import {
  CContainer,
  CCard,
  CCardBody,
  CCardHeader,
  CButton,
  CModal,
  CModalHeader,
  CModalBody,
  CRow,
  CCol,
  CBadge,
} from "@coreui/react";
import { FadeLoader } from "react-spinners";
import SuspendUserControl from "../components/SuspendUser/SuspendUserControl";
import ActivityTable from "../components/Activity/ActivityTable";
import { loginPlatformLabel, loginProviderLabel } from "../../utils/Functions/Admin/activityApi";
import { resolveS3UrlForDisplay } from "../../utils/Functions/Others/resolveS3Url";

const ACTIVITY_TABS = [
  { key: "logins", label: "Sign-ins" },
  { key: "by", label: "By this user" },
  { key: "on", label: "On this account" },
];

const ManageUser = () => {
  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);
  const username = queryParams.get("username");
  const navigate = useNavigate();

  const [userData, setUserData] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [activityTab, setActivityTab] = useState("logins");
  const [activityVersion, setActivityVersion] = useState(0); // bumped after an admin action so the Activity card shows it
  const [imageModalVisible, setImageModalVisible] = useState(false);
  const [selectedImage, setSelectedImage] = useState("");

  const latestRequest = useRef(0);
  // `silent`: refresh after an action — keep the page on screen and swap in the fresh record.
  const loadUser = useCallback(
    async ({ silent = false } = {}) => {
      const request = ++latestRequest.current; // a reply for a previously opened user must not win
      if (!silent) {
        setLoading(true);
        setLoadError("");
      }
      try {
        if (!username) throw new Error("No user selected.");
        const user = await getUserInfo(username);
        if (!user) throw new Error(`No user found with userName "${username}".`);
        if (request === latestRequest.current) setUserData(user);
      } catch (err) {
        if (request !== latestRequest.current) return;
        if (silent) toast.error("Saved, but we couldn't refresh this user. Reload the page to see the latest.");
        else setLoadError(err?.message || "We couldn't load this user.");
      } finally {
        if (request === latestRequest.current) setLoading(false);
      }
    },
    [username]
  );

  useEffect(() => {
    loadUser();
    return () => {
      latestRequest.current += 1; // drop replies after unmount / user change
    };
  }, [loadUser]);

  const afterAdminAction = () => {
    setActivityVersion((v) => v + 1);
    return loadUser({ silent: true });
  };

  const updateVerification = async (status) => {
    try {
      await updateUserVerification("user", userData.userName, status);
      toast.success(status ? "User verified." : "Verification removed.");
      await afterAdminAction();
    } catch (err) {
      toast.error(err.message || "We couldn't update verification.");
    }
  };

  const seeDetails = async (type, uid) => {
    switch (type) {
      case "vets":
        navigate(`/dashboard/DetailPage?type=vets&uid=${uid}`);
        break;
      case "creches":
        navigate(`/dashboard/DetailPage?type=creches&uid=${uid}`);
        break;
      default:
        break;
    }
  };

  const openImageModal = (imageUrl) => {
    setSelectedImage(imageUrl);
    setImageModalVisible(true);
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return "N/A";
    return new Date(timestamp).toLocaleString();
  };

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
  } else if (loadError) {
    return (
      <CContainer fluid className="py-3">
        <CButton color="secondary" className="mb-3" onClick={() => navigate(-1)}>
          ← Back
        </CButton>
        <p className="text-danger" role="alert">
          {loadError}
        </p>
      </CContainer>
    );
  } else {
    const fullName = `${userData.firstName || ""} ${userData.lastName || ""}`.trim() || "N/A";
    // Reads return the profile photo as a photo object ({ url, … }); older records stored a plain URL.
    const profilePhotoUrl = typeof userData.profilePhoto === "string" ? userData.profilePhoto : userData.profilePhoto?.url || "";
    const suspended = userData.suspended === true;
    const suspension = userData.suspension || {};

    return (
      <>
        <CContainer fluid>
          {/* Image Modal */}
          <CModal
            visible={imageModalVisible}
            onClose={() => setImageModalVisible(false)}
            alignment="center"
            size="xl"
          >
            <CModalHeader>
              <h5>Image Preview</h5>
            </CModalHeader>
            <CModalBody className="text-center">
              <img
                src={selectedImage}
                alt="Preview"
                style={{
                  width: "100%",
                  height: "auto",
                  maxHeight: "80vh",
                  objectFit: "contain",
                }}
                onError={(e) => {
                  e.target.src = "https://via.placeholder.com/400?text=Image+Not+Found";
                }}
              />
            </CModalBody>
          </CModal>

          <CRow className="mb-3">
            <CCol>
              <div className="mb-3">
                <CButton color="secondary" onClick={() => navigate(-1)}>
                  ← Back
                </CButton>
              </div>
              <CCard>
                <CCardHeader>
                  <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                    <h4 className="mb-0 text-break">{fullName}</h4>
                    <div className="d-flex flex-wrap gap-2">
                      <CButton color="info" variant="outline" onClick={() => navigate(`/dashboard/support-view?username=${encodeURIComponent(username)}`)}>
                        Support view
                      </CButton>
                      <CButton
                        color={userData.verified ? "success" : "warning"}
                        onClick={() => updateVerification(!userData.verified)}
                      >
                        {userData.verified ? "✓ Verified" : "✗ Not Verified"}
                      </CButton>
                      <SuspendUserControl
                        userName={userData.userName}
                        displayName={fullName === "N/A" ? "" : fullName}
                        suspended={suspended}
                        isAdminAccount={userData.customRole === "admin"}
                        onChanged={afterAdminAction}
                      />
                    </div>
                  </div>
                </CCardHeader>
                <CCardBody>
                  {suspended ? (
                    <div className="alert alert-danger" role="status">
                      <strong>Account suspended</strong>
                      {suspension.at ? ` on ${formatDate(suspension.at)}` : ""}
                      {suspension.by ? ` by ${suspension.by}` : ""}.
                      {suspension.reason ? <div className="mt-1 text-break">Reason: {suspension.reason}</div> : null}
                    </div>
                  ) : null}
                  {!suspended && suspension.liftedAt ? (
                    <p className="small text-medium-emphasis" role="status">
                      Suspension lifted on {formatDate(suspension.liftedAt)}
                      {suspension.liftedBy ? ` by ${suspension.liftedBy}` : ""}
                      {suspension.reason ? ` (was: ${suspension.reason})` : ""}.
                    </p>
                  ) : null}
                  <CRow>
                    {/* Profile Photo */}
                    {profilePhotoUrl && (
                      <CCol xs={12} md={3} className="mb-4">
                        <div className="text-center">
                          <h6>Profile Photo</h6>
                          <img
                            src={resolveS3UrlForDisplay(profilePhotoUrl)}
                            alt="Profile"
                            style={{
                              width: "100%",
                              maxWidth: "300px",
                              height: "auto",
                              borderRadius: "8px",
                              border: "2px solid #dee2e6",
                              cursor: "pointer",
                            }}
                            onClick={() => openImageModal(resolveS3UrlForDisplay(profilePhotoUrl))}
                            onError={(e) => {
                              e.target.style.display = "none";
                            }}
                          />
                        </div>
                      </CCol>
                    )}

                    {/* Basic Information */}
                    <CCol xs={12} md={profilePhotoUrl ? 9 : 12} className="text-break">
                      <h5 className="mb-3">Basic Information</h5>
                      <CRow className="mb-2">
                        <CCol xs={12} sm={6}>
                          <strong>First Name:</strong> {userData.firstName || "N/A"}
                        </CCol>
                        <CCol xs={12} sm={6}>
                          <strong>Last Name:</strong> {userData.lastName || "N/A"}
                        </CCol>
                      </CRow>
                      <CRow className="mb-2">
                        <CCol xs={12} sm={6}>
                          <strong>Email:</strong> {userData.email || "N/A"}
                        </CCol>
                        <CCol xs={12} sm={6}>
                          <strong>Mobile:</strong> {userData.mobile || "N/A"}
                        </CCol>
                      </CRow>
                      <CRow className="mb-2">
                        <CCol xs={12} sm={6}>
                          <strong>Username:</strong> {userData.userName || "N/A"}
                        </CCol>
                        <CCol xs={12} sm={6}>
                          <strong>IDP Username:</strong> {userData.idpUserName || "N/A"}
                        </CCol>
                      </CRow>
                      <CRow className="mb-2">
                        <CCol xs={12}>
                          <strong>Last sign-in:</strong>{" "}
                          {userData.lastLoginAt
                            ? `${formatDate(userData.lastLoginAt)} · ${loginProviderLabel(userData.lastLoginProvider)} · ${loginPlatformLabel(userData.lastLoginPlatform)}`
                            : "Not recorded yet"}
                        </CCol>
                      </CRow>
                      {userData.about && (
                        <CRow className="mb-2">
                          <CCol xs={12}>
                            <strong>About:</strong>
                            <p className="mt-1">{userData.about}</p>
                          </CCol>
                        </CRow>
                      )}
                      {userData.customRole && (
                        <CRow className="mb-2">
                          <CCol xs={12}>
                            <strong>Custom Role:</strong>{" "}
                            <CBadge color="info">{userData.customRole}</CBadge>
                          </CCol>
                        </CRow>
                      )}
                    </CCol>
                  </CRow>
                </CCardBody>
              </CCard>
            </CCol>
          </CRow>

          <CRow>
            {/* Location Information */}
            <CCol xs={12} md={6} className="mb-3">
              <CCard>
                <CCardHeader>Location Information</CCardHeader>
                <CCardBody className="text-break">
                  {userData.location ? (
                    <>
                      <div className="mb-2">
                        <strong>Address:</strong> {userData.location.address || "N/A"}
                      </div>
                      <div className="mb-2">
                        <strong>City:</strong> {userData.location.city || "N/A"}
                      </div>
                      <div className="mb-2">
                        <strong>State:</strong> {userData.location.state || "N/A"}
                      </div>
                      <div className="mb-2">
                        <strong>Zip Code:</strong> {userData.location.zip || userData.location.pin_code || "N/A"}
                      </div>
                      <div className="mb-2">
                        <strong>Country:</strong> {userData.location.country || "N/A"}
                      </div>
                      {(userData.location.latitude || userData.location.lat) && (
                        <>
                          <div className="mb-2">
                            <strong>Latitude:</strong> {userData.location.latitude || userData.location.lat}
                          </div>
                          <div className="mb-2">
                            <strong>Longitude:</strong> {userData.location.longitude || userData.location.long}
                          </div>
                        </>
                      )}
                    </>
                  ) : (
                    <p>Location information not available</p>
                  )}
                  {userData.timezone && (
                    <div className="mb-2 mt-3">
                      <strong>Timezone:</strong> {userData.timezone}
                    </div>
                  )}
                </CCardBody>
              </CCard>
            </CCol>

            {/* User Associations */}
            <CCol xs={12} md={6} className="mb-3">
              <CCard>
                <CCardHeader>User Associations</CCardHeader>
                <CCardBody>
                  {userData.pets && Array.isArray(userData.pets) && userData.pets.length > 0 && (
                    <div className="mb-3">
                      <strong>Pets ({userData.pets.length}):</strong>
                      <div className="mt-2">
                        {userData.pets.map((pet, idx) => (
                          <CBadge key={idx} color="primary" className="me-1 mb-1">
                            {pet}
                          </CBadge>
                        ))}
                      </div>
                    </div>
                  )}
                  {userData.vets && Array.isArray(userData.vets) && userData.vets.length > 0 && (
                    <div className="mb-3">
                      <strong>Vets ({userData.vets.length}):</strong>
                      <div className="mt-2">
                        {userData.vets.map((vet, idx) => (
                          <div key={idx} className="mb-2">
                            <CBadge color="success" className="me-1">
                              {vet}
                            </CBadge>
                            <CButton
                              size="sm"
                              color="success"
                              variant="outline"
                              onClick={() => seeDetails("vets", vet)}
                            >
                              View Details
                            </CButton>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {userData.creches && Array.isArray(userData.creches) && userData.creches.length > 0 && (
                    <div className="mb-3">
                      <strong>Creches ({userData.creches.length}):</strong>
                      <div className="mt-2">
                        {userData.creches.map((creche, idx) => (
                          <div key={idx} className="mb-2">
                            <CBadge color="info" className="me-1">
                              {creche}
                            </CBadge>
                            <CButton
                              size="sm"
                              color="info"
                              variant="outline"
                              onClick={() => seeDetails("creches", creche)}
                            >
                              View Details
                            </CButton>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {userData.ngo && Array.isArray(userData.ngo) && userData.ngo.length > 0 && (
                    <div className="mb-3">
                      <strong>NGO ({userData.ngo.length}):</strong>
                      <div className="mt-2">
                        {userData.ngo.map((ngo, idx) => (
                          <CBadge key={idx} color="warning" className="me-1 mb-1">
                            {ngo}
                          </CBadge>
                        ))}
                      </div>
                    </div>
                  )}
                  {userData.activists && Array.isArray(userData.activists) && userData.activists.length > 0 && (
                    <div className="mb-3">
                      <strong>Activists ({userData.activists.length}):</strong>
                      <div className="mt-2">
                        {userData.activists.map((activist, idx) => (
                          <CBadge key={idx} color="secondary" className="me-1 mb-1">
                            {activist}
                          </CBadge>
                        ))}
                      </div>
                    </div>
                  )}
                  {userData.services && Array.isArray(userData.services) && userData.services.length > 0 && (
                    <div className="mb-2">
                      <strong>Services ({userData.services.length}):</strong>
                      <div className="mt-2">
                        {userData.services.map((service, idx) => (
                          <CBadge key={idx} color="dark" className="me-1 mb-1">
                            {service}
                          </CBadge>
                        ))}
                      </div>
                    </div>
                  )}
                </CCardBody>
              </CCard>
            </CCol>
          </CRow>

          {/* Devices Information */}
          {userData.devices && Array.isArray(userData.devices) && userData.devices.length > 0 && (
            <CRow className="mb-3">
              <CCol xs={12}>
                <CCard>
                  <CCardHeader>Devices ({userData.devices.length})</CCardHeader>
                  <CCardBody>
                    <CRow>
                      {userData.devices.map((device, idx) => (
                        <CCol xs={12} md={6} lg={4} key={idx} className="mb-3">
                          <CCard>
                            <CCardBody className="text-break">
                              <div className="mb-2">
                                <strong>Type:</strong> {device.type || "N/A"}
                              </div>
                              <div className="mb-2">
                                <strong>Model:</strong> {device.model || "N/A"}
                              </div>
                              <div className="mb-2">
                                <strong>OS:</strong> {device.os || "N/A"}
                              </div>
                              <div className="mb-2">
                                <strong>Resolution:</strong> {device.resolution || "N/A"}
                              </div>
                              <div className="mb-2">
                                <strong>Device ID:</strong> {device.deviceId || "N/A"}
                              </div>
                              <div className="mb-2">
                                <strong>Added At:</strong> {formatDate(device.addedAt)}
                              </div>
                              <div className="mb-2">
                                <strong>Last Active:</strong> {formatDate(device.lastActiveAt)}
                              </div>
                            </CCardBody>
                          </CCard>
                        </CCol>
                      ))}
                    </CRow>
                  </CCardBody>
                </CCard>
              </CCol>
            </CRow>
          )}

          {/* Photos Gallery */}
          {userData.photos && Array.isArray(userData.photos) && userData.photos.length > 0 && (
            <CRow className="mb-3">
              <CCol xs={12}>
                <CCard>
                  <CCardHeader>Photos Gallery</CCardHeader>
                  <CCardBody>
                    <CRow>
                      {userData.photos.map((photo, idx) => (
                        <CCol xs={12} sm={6} md={4} lg={3} key={idx} className="mb-3">
                          <div className="text-center">
                            {photo.isIdProof && (
                              <CBadge color="warning" className="mb-2">
                                ID Proof
                              </CBadge>
                            )}
                            <img
                              src={resolveS3UrlForDisplay(photo.url)}
                              alt={`Gallery item ${idx + 1}`}
                              style={{
                                width: "100%",
                                height: "200px",
                                objectFit: "cover",
                                borderRadius: "8px",
                                border: "2px solid #dee2e6",
                                cursor: "pointer",
                              }}
                              onClick={() => openImageModal(resolveS3UrlForDisplay(photo.url))}
                              onError={(e) => {
                                e.target.style.display = "none";
                              }}
                            />
                          </div>
                        </CCol>
                      ))}
                    </CRow>
                  </CCardBody>
                </CCard>
              </CCol>
            </CRow>
          )}

          {/* Activity log: sign-ins, what they did, what was done to their account */}
          <CRow className="mb-3">
            <CCol xs={12}>
              <CCard>
                <CCardHeader className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                  <span>Activity</span>
                  <div className="d-flex flex-wrap gap-1" role="group" aria-label="Activity view">
                    {ACTIVITY_TABS.map((tab) => (
                      <CButton
                        key={tab.key}
                        size="sm"
                        color="secondary"
                        variant={activityTab === tab.key ? undefined : "outline"}
                        aria-pressed={activityTab === tab.key}
                        onClick={() => setActivityTab(tab.key)}
                      >
                        {tab.label}
                      </CButton>
                    ))}
                  </div>
                </CCardHeader>
                <CCardBody>
                  {activityTab === "logins" ? (
                    <ActivityTable
                      key="logins"
                      label="Sign-ins"
                      filters={{ userName: userData.userName }}
                      kind="LOGIN"
                      showKind={false}
                      showWho={false}
                      refreshKey={activityVersion}
                    />
                  ) : null}
                  {activityTab === "by" ? (
                    <ActivityTable key="by" label="By this user" filters={{ userName: userData.userName }} showWho={false} refreshKey={activityVersion} />
                  ) : null}
                  {activityTab === "on" ? (
                    <ActivityTable key="on" label="On this account" filters={{ entity: "user", entityReference: userData.userName }} refreshKey={activityVersion} />
                  ) : null}
                </CCardBody>
              </CCard>
            </CCol>
          </CRow>

          {/* Additional Information */}
          <CRow>
            <CCol xs={12}>
              <CCard>
                <CCardHeader>Additional Information</CCardHeader>
                <CCardBody>
                  <CRow>
                    <CCol xs={12} sm={6} md={4}>
                      <strong>Created At:</strong> {formatDate(userData.crdt)}
                    </CCol>
                    <CCol xs={12} sm={6} md={4}>
                      <strong>Updated At:</strong> {formatDate(userData.upddt)}
                    </CCol>
                    {userData.lastAIOperationExecutedAt && (
                      <CCol xs={12} sm={6} md={4}>
                        <strong>Last AI Operation:</strong> {formatDate(userData.lastAIOperationExecutedAt)}
                      </CCol>
                    )}
                  </CRow>
                  {userData.profileCompletionMask !== undefined && (
                    <CRow className="mt-2">
                      <CCol xs={12} sm={6} md={4}>
                        <strong>Profile Completion Mask:</strong> {userData.profileCompletionMask}
                      </CCol>
                    </CRow>
                  )}
                </CCardBody>
              </CCard>
            </CCol>
          </CRow>
        </CContainer>
      </>
    );
  }
};

export default ManageUser;
