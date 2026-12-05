import {
  CCard,
  CCardBody,
  CContainer,
  CCardHeader,
  CButton,
  CRow,
  CCol,
  CBadge,
  CFormInput,
  CFormTextarea,
  CFormLabel,
  CFormSelect,
  CFormSwitch,
  CFormCheck,
} from "@coreui/react";
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { useImageModal, formatDate } from "./CommonDetailUtils";
import { updatePlace } from "../../../utils/Functions/places/updatePlace";
import { resolveS3UrlForDisplay } from "../../../utils/Functions/Others/resolveS3Url";
import {
  PLACE_TYPES,
  PET_POLICIES,
  PET_AMENITIES,
  PLACE_STATUSES,
  PLACE_SOURCES,
  PLACE_STATUS_COLORS,
  humanizeEnum,
} from "../../../utils/Functions/places/placeConstants";

const LOCATION_FIELDS = ["address", "city", "state", "zip", "country"];

const formatOpeningHours = (hours) => {
  if (hours == null || hours === "") return "";
  if (Array.isArray(hours)) return hours.join("\n");
  if (typeof hours === "object") return JSON.stringify(hours, null, 2);
  return String(hours);
};

const buildFormData = (data) => ({
  name: data.name || "",
  placeType: data.placeType || "",
  category: data.category || "",
  description: data.description || "",
  status: data.status || "PENDING_REVIEW",
  source: data.source || "",
  petFriendly: data.petFriendly !== false,
  petPolicy: data.petPolicy || "",
  petAmenities: Array.isArray(data.petAmenities) ? data.petAmenities : [],
  petSizeLimit: data.petSizeLimit || "",
  priceLevel: data.priceLevel != null ? String(data.priceLevel) : "",
  website: data.website || "",
  openingHours: formatOpeningHours(data.openingHours),
  startDate: data.startDate != null ? String(data.startDate) : "",
  endDate: data.endDate != null ? String(data.endDate) : "",
  contact: {
    phone: data.contact?.phone || "",
    email: data.contact?.email || "",
  },
  location: {
    ...(data.location || {}),
    lat: data.location?.lat ?? data.location?.latitude ?? "",
    long: data.location?.long ?? data.location?.longitude ?? "",
  },
  attributes:
    data.attributes && Object.keys(data.attributes).length > 0
      ? JSON.stringify(data.attributes, null, 2)
      : "",
});

// Keeps the stored shape of fields whose type varies between records (string vs array vs epoch).
const parseOpeningHours = (text, original) => {
  if (Array.isArray(original)) {
    return text.split("\n").map((l) => l.trim()).filter(Boolean);
  }
  if (original && typeof original === "object") {
    return JSON.parse(text);
  }
  return text;
};

const parseDateField = (text, original) => {
  if (typeof original === "number" && text !== "" && !isNaN(Number(text))) {
    return Number(text);
  }
  return text;
};

const DetailRow = ({ label, children }) => (
  <div className="mb-2">
    <strong>{label}:</strong> {children ?? "N/A"}
  </div>
);

/** `onChanged` re-fetches the record after a save / verification (DetailPage), without reloading the page. */
const PlaceDetailPage = ({ data: initialData, onChanged = async () => {} }) => {
  const navigate = useNavigate();
  const { openImageModal, ImageModal } = useImageModal();
  const [isEditMode, setIsEditMode] = useState(false);
  const [formData, setFormData] = useState(buildFormData({}));
  const [photos, setPhotos] = useState([]);
  const [photosChanged, setPhotosChanged] = useState(false);
  const [loading, setLoading] = useState(false);

  const resetForm = () => {
    if (initialData) {
      setFormData(buildFormData(initialData));
      setPhotos(initialData.photos || []);
      setPhotosChanged(false);
    }
  };

  useEffect(resetForm, [initialData]); // eslint-disable-line react-hooks/exhaustive-deps

  const isVerified = initialData.status === "PUBLISHED";
  const profilePhoto =
    initialData.profilePhoto ||
    (initialData.photos || []).find((p) => p.isProfile)?.url;

  const updateVerification = async () => {
    const nextStatus = isVerified ? "PENDING_REVIEW" : "PUBLISHED";
    const confirmMsg = isVerified
      ? "Unverify this place? It will move back to Pending Review."
      : "Verify and publish this place?";
    if (!window.confirm(confirmMsg)) return;
    try {
      await updatePlace(initialData.uid, { status: nextStatus });
      toast.success(nextStatus === "PUBLISHED" ? "Place verified and published." : "Place moved back to Pending Review.");
      await onChanged();
    } catch (err) {
      toast.error(err.message || "We couldn't update this place.");
    }
  };

  const handleInputChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleNestedChange = (group, field, value) => {
    setFormData((prev) => ({
      ...prev,
      [group]: { ...prev[group], [field]: value },
    }));
  };

  const toggleAmenity = (amenity) => {
    setFormData((prev) => ({
      ...prev,
      petAmenities: prev.petAmenities.includes(amenity)
        ? prev.petAmenities.filter((a) => a !== amenity)
        : [...prev.petAmenities, amenity],
    }));
  };

  const handlePhotoRemove = (index) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
    setPhotosChanged(true);
  };

  const handleSetProfilePhoto = (index) => {
    setPhotos((prev) => prev.map((p, i) => ({ ...p, isProfile: i === index })));
    setPhotosChanged(true);
  };

  const handleSave = async () => {
    if (!formData.name.trim() || !formData.placeType) {
      toast.error("Name and Place Type are required.");
      return;
    }

    let attributes;
    let openingHours;
    try {
      attributes = formData.attributes.trim() ? JSON.parse(formData.attributes) : {};
      openingHours = parseOpeningHours(formData.openingHours, initialData.openingHours);
    } catch (e) {
      toast.error("Attributes / Opening Hours must be valid JSON: " + e.message);
      return;
    }

    const { lat, long, ...restLocation } = formData.location;
    const location = { ...restLocation };
    if (lat !== "" && lat != null) location.lat = Number(lat);
    if (long !== "" && long != null) location.long = Number(long);
    delete location.latitude;
    delete location.longitude;

    const payload = {
      name: formData.name.trim(),
      placeType: formData.placeType,
      category: formData.category,
      description: formData.description,
      status: formData.status,
      petFriendly: formData.petFriendly,
      petAmenities: formData.petAmenities,
      petSizeLimit: formData.petSizeLimit,
      website: formData.website,
      openingHours,
      contact: formData.contact,
      location,
      attributes,
    };
    ["startDate", "endDate"].forEach((f) => {
      if (formData[f] !== "" || initialData[f] != null) {
        payload[f] = parseDateField(formData[f], initialData[f]);
      }
    });
    if (formData.petPolicy) payload.petPolicy = formData.petPolicy;
    if (formData.source) payload.source = formData.source;
    if (formData.priceLevel !== "") payload.priceLevel = Number(formData.priceLevel);
    if (photosChanged) {
      // The API stores each photo object as sent (photos replace the whole list), so keep every stored field
      // (attribution, ID-proof flag, …) and change only which one is the profile photo.
      payload.photos = photos.map((photo) => ({ ...photo, isProfile: !!photo.isProfile }));
    }

    try {
      setLoading(true);
      await updatePlace(initialData.uid, payload);
      toast.success("Place details updated.");
      setIsEditMode(false);
      await onChanged();
    } catch (error) {
      toast.error("Error updating place details: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setIsEditMode(false);
    resetForm();
  };

  const loc = initialData.location || {};

  return (
    <>
      <ImageModal />
      <CContainer fluid>
        <CRow className="mb-3">
          <CCol>
            <div className="mb-3">
              <CButton color="secondary" onClick={() => navigate(-1)}>
                ← Back
              </CButton>
            </div>
            <CCard>
              <CCardHeader>
                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                  <div className="d-flex align-items-center gap-2">
                    <h4 className="mb-0">{initialData.name || "Place Details"}</h4>
                    {initialData.status && (
                      <CBadge color={PLACE_STATUS_COLORS[initialData.status] || "secondary"}>
                        {humanizeEnum(initialData.status)}
                      </CBadge>
                    )}
                  </div>
                  <div className="d-flex gap-2">
                    {!isEditMode ? (
                      <>
                        <CButton color="primary" onClick={() => setIsEditMode(true)}>
                          Edit Details
                        </CButton>
                        <CButton
                          color={isVerified ? "success" : "warning"}
                          onClick={updateVerification}
                        >
                          {isVerified ? "✓ Verified" : "✗ Not Verified"}
                        </CButton>
                      </>
                    ) : (
                      <>
                        <CButton color="success" onClick={handleSave} disabled={loading}>
                          {loading ? "Saving..." : "Save Changes"}
                        </CButton>
                        <CButton color="secondary" onClick={handleCancel}>
                          Cancel
                        </CButton>
                      </>
                    )}
                  </div>
                </div>
              </CCardHeader>
              <CCardBody>
                <CRow>
                  {profilePhoto && (
                    <CCol xs={12} md={3} className="mb-4">
                      <div className="text-center">
                        <h6>Profile Photo</h6>
                        <img
                          src={resolveS3UrlForDisplay(profilePhoto)}
                          alt="Profile"
                          style={{
                            width: "100%",
                            maxWidth: "300px",
                            height: "auto",
                            borderRadius: "8px",
                            border: "2px solid #dee2e6",
                            cursor: "pointer",
                          }}
                          onClick={() => openImageModal(resolveS3UrlForDisplay(profilePhoto))}
                          onError={(e) => {
                            e.target.style.display = "none";
                          }}
                        />
                      </div>
                    </CCol>
                  )}

                  <CCol xs={12} md={profilePhoto ? 9 : 12}>
                    <h5 className="mb-3">Basic Information</h5>
                    {!isEditMode ? (
                      <>
                        <CRow className="mb-2">
                          <CCol xs={12} sm={6}>
                            <strong>Name:</strong> {initialData.name || "N/A"}
                          </CCol>
                          <CCol xs={12} sm={6}>
                            <strong>Place Type:</strong> {humanizeEnum(initialData.placeType) || "N/A"}
                          </CCol>
                        </CRow>
                        <CRow className="mb-2">
                          <CCol xs={12} sm={6}>
                            <strong>Category:</strong> {initialData.category || "N/A"}
                          </CCol>
                          <CCol xs={12} sm={6}>
                            <strong>Price Level:</strong>{" "}
                            {initialData.priceLevel ? "₹".repeat(initialData.priceLevel) : "N/A"}
                          </CCol>
                        </CRow>
                        <CRow className="mb-2">
                          <CCol xs={12} sm={6}>
                            <strong>Status:</strong> {humanizeEnum(initialData.status) || "N/A"}
                          </CCol>
                          <CCol xs={12} sm={6}>
                            <strong>Source:</strong> {initialData.source || "N/A"}
                          </CCol>
                        </CRow>
                        <CRow className="mb-2">
                          <CCol xs={12} sm={6}>
                            <strong>UID:</strong> {initialData.uid || "N/A"}
                          </CCol>
                          <CCol xs={12} sm={6}>
                            <strong>Submitted By:</strong> {initialData.submittedBy || "N/A"}
                          </CCol>
                        </CRow>
                        {initialData.description && (
                          <CRow className="mb-2">
                            <CCol xs={12}>
                              <strong>Description:</strong>
                              <p className="mt-1">{initialData.description}</p>
                            </CCol>
                          </CRow>
                        )}
                      </>
                    ) : (
                      <>
                        <CRow>
                          <CCol xs={12} sm={6} className="mb-3">
                            <CFormLabel htmlFor="place-name">Name *</CFormLabel>
                            <CFormInput id="place-name"
                              type="text"
                              value={formData.name}
                              onChange={(e) => handleInputChange("name", e.target.value)}
                            />
                          </CCol>
                          <CCol xs={12} sm={6} className="mb-3">
                            <CFormLabel htmlFor="place-place-type">Place Type *</CFormLabel>
                            <CFormSelect id="place-place-type"
                              value={formData.placeType}
                              onChange={(e) => handleInputChange("placeType", e.target.value)}
                            >
                              <option value="">Select type</option>
                              {PLACE_TYPES.map((t) => (
                                <option key={t} value={t}>
                                  {humanizeEnum(t)}
                                </option>
                              ))}
                            </CFormSelect>
                          </CCol>
                        </CRow>
                        <CRow>
                          <CCol xs={12} sm={6} className="mb-3">
                            <CFormLabel htmlFor="place-category">Category</CFormLabel>
                            <CFormInput id="place-category"
                              type="text"
                              value={formData.category}
                              onChange={(e) => handleInputChange("category", e.target.value)}
                            />
                          </CCol>
                          <CCol xs={12} sm={6} className="mb-3">
                            <CFormLabel htmlFor="place-price-level">Price Level</CFormLabel>
                            <CFormSelect id="place-price-level"
                              value={formData.priceLevel}
                              onChange={(e) => handleInputChange("priceLevel", e.target.value)}
                            >
                              <option value="">Not set</option>
                              {[1, 2, 3, 4].map((n) => (
                                <option key={n} value={n}>
                                  {"₹".repeat(n)}
                                </option>
                              ))}
                            </CFormSelect>
                          </CCol>
                        </CRow>
                        <CRow>
                          <CCol xs={12} sm={6} className="mb-3">
                            <CFormLabel htmlFor="place-status">Status</CFormLabel>
                            <CFormSelect id="place-status"
                              value={formData.status}
                              onChange={(e) => handleInputChange("status", e.target.value)}
                            >
                              {PLACE_STATUSES.map((s) => (
                                <option key={s} value={s}>
                                  {humanizeEnum(s)}
                                </option>
                              ))}
                            </CFormSelect>
                          </CCol>
                          <CCol xs={12} sm={6} className="mb-3">
                            <CFormLabel htmlFor="place-source">Source</CFormLabel>
                            <CFormSelect id="place-source"
                              value={formData.source}
                              onChange={(e) => handleInputChange("source", e.target.value)}
                            >
                              <option value="">Not set</option>
                              {PLACE_SOURCES.map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </CFormSelect>
                          </CCol>
                        </CRow>
                        <CRow>
                          <CCol xs={12} className="mb-3">
                            <CFormLabel htmlFor="place-description">Description</CFormLabel>
                            <CFormTextarea id="place-description"
                              value={formData.description}
                              onChange={(e) => handleInputChange("description", e.target.value)}
                              rows={4}
                            />
                          </CCol>
                        </CRow>
                      </>
                    )}
                  </CCol>
                </CRow>
              </CCardBody>
            </CCard>
          </CCol>
        </CRow>

        <CRow>
          <CCol xs={12} md={6} className="mb-3">
            <CCard className="h-100">
              <CCardHeader>Pet Policy</CCardHeader>
              <CCardBody>
                {!isEditMode ? (
                  <>
                    <DetailRow label="Pet Friendly">
                      {initialData.petFriendly === false ? "No" : "Yes"}
                    </DetailRow>
                    <DetailRow label="Pet Policy">
                      {humanizeEnum(initialData.petPolicy) || "N/A"}
                    </DetailRow>
                    <DetailRow label="Pet Size Limit">{initialData.petSizeLimit || "N/A"}</DetailRow>
                    <div className="mb-2">
                      <strong>Pet Amenities:</strong>
                      <div className="mt-2">
                        {Array.isArray(initialData.petAmenities) &&
                        initialData.petAmenities.length > 0
                          ? initialData.petAmenities.map((a) => (
                              <CBadge key={a} color="success" className="me-1 mb-1">
                                {humanizeEnum(a)}
                              </CBadge>
                            ))
                          : "None"}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="mb-3">
                      <CFormSwitch
                        id="place-pet-friendly"
                        label="Pet Friendly"
                        checked={formData.petFriendly}
                        onChange={(e) => handleInputChange("petFriendly", e.target.checked)}
                      />
                    </div>
                    <div className="mb-3">
                      <CFormLabel htmlFor="place-pet-policy">Pet Policy</CFormLabel>
                      <CFormSelect id="place-pet-policy"
                        value={formData.petPolicy}
                        onChange={(e) => handleInputChange("petPolicy", e.target.value)}
                      >
                        <option value="">Not set</option>
                        {PET_POLICIES.map((p) => (
                          <option key={p} value={p}>
                            {humanizeEnum(p)}
                          </option>
                        ))}
                      </CFormSelect>
                    </div>
                    <div className="mb-3">
                      <CFormLabel htmlFor="place-pet-size-limit">Pet Size Limit</CFormLabel>
                      <CFormInput id="place-pet-size-limit"
                        type="text"
                        value={formData.petSizeLimit}
                        onChange={(e) => handleInputChange("petSizeLimit", e.target.value)}
                        placeholder="e.g. up to 20kg"
                      />
                    </div>
                    <div className="mb-3">
                      <div className="form-label" id="place-pet-amenities">
                        Pet Amenities
                      </div>
                      <div role="group" aria-labelledby="place-pet-amenities">
                        {PET_AMENITIES.map((a) => (
                          <CFormCheck
                            key={a}
                            inline
                            id={`amenity-${a}`}
                            label={humanizeEnum(a)}
                            checked={formData.petAmenities.includes(a)}
                            onChange={() => toggleAmenity(a)}
                          />
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </CCardBody>
            </CCard>
          </CCol>

          <CCol xs={12} md={6} className="mb-3">
            <CCard className="h-100">
              <CCardHeader>Contact & Hours</CCardHeader>
              <CCardBody>
                {!isEditMode ? (
                  <>
                    <DetailRow label="Phone">{initialData.contact?.phone || "N/A"}</DetailRow>
                    <DetailRow label="Email">{initialData.contact?.email || "N/A"}</DetailRow>
                    <DetailRow label="Website">
                      {initialData.website ? (
                        <a href={initialData.website} target="_blank" rel="noreferrer">
                          {initialData.website}
                        </a>
                      ) : (
                        "N/A"
                      )}
                    </DetailRow>
                    <div className="mb-2">
                      <strong>Opening Hours:</strong>
                      <div className="mt-1" style={{ whiteSpace: "pre-line" }}>
                        {formatOpeningHours(initialData.openingHours) || "N/A"}
                      </div>
                    </div>
                    {(initialData.placeType === "EVENT" ||
                      initialData.startDate ||
                      initialData.endDate) && (
                      <>
                        <DetailRow label="Start Date">{initialData.startDate || "N/A"}</DetailRow>
                        <DetailRow label="End Date">{initialData.endDate || "N/A"}</DetailRow>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <div className="mb-3">
                      <CFormLabel htmlFor="place-phone">Phone</CFormLabel>
                      <CFormInput id="place-phone"
                        type="text"
                        value={formData.contact.phone}
                        onChange={(e) => handleNestedChange("contact", "phone", e.target.value)}
                      />
                    </div>
                    <div className="mb-3">
                      <CFormLabel htmlFor="place-email">Email</CFormLabel>
                      <CFormInput id="place-email"
                        type="email"
                        value={formData.contact.email}
                        onChange={(e) => handleNestedChange("contact", "email", e.target.value)}
                      />
                    </div>
                    <div className="mb-3">
                      <CFormLabel htmlFor="place-website">Website</CFormLabel>
                      <CFormInput id="place-website"
                        type="text"
                        value={formData.website}
                        onChange={(e) => handleInputChange("website", e.target.value)}
                      />
                    </div>
                    <div className="mb-3">
                      <CFormLabel htmlFor="place-opening-hours">Opening Hours</CFormLabel>
                      <CFormTextarea id="place-opening-hours"
                        value={formData.openingHours}
                        onChange={(e) => handleInputChange("openingHours", e.target.value)}
                        rows={3}
                        placeholder="9am-11pm"
                      />
                    </div>
                    {(formData.placeType === "EVENT" || formData.startDate || formData.endDate) && (
                      <CRow>
                        <CCol xs={6} className="mb-3">
                          <CFormLabel htmlFor="place-start-date">Start Date</CFormLabel>
                          <CFormInput id="place-start-date"
                            type="text"
                            value={formData.startDate}
                            onChange={(e) => handleInputChange("startDate", e.target.value)}
                          />
                        </CCol>
                        <CCol xs={6} className="mb-3">
                          <CFormLabel htmlFor="place-end-date">End Date</CFormLabel>
                          <CFormInput id="place-end-date"
                            type="text"
                            value={formData.endDate}
                            onChange={(e) => handleInputChange("endDate", e.target.value)}
                          />
                        </CCol>
                      </CRow>
                    )}
                  </>
                )}
              </CCardBody>
            </CCard>
          </CCol>
        </CRow>

        <CRow>
          <CCol xs={12} md={6} className="mb-3">
            <CCard className="h-100">
              <CCardHeader>Location Information</CCardHeader>
              <CCardBody>
                {!isEditMode ? (
                  initialData.location ? (
                    <>
                      <DetailRow label="Address">{loc.address || "N/A"}</DetailRow>
                      <DetailRow label="City">{loc.city || "N/A"}</DetailRow>
                      <DetailRow label="State">{loc.state || "N/A"}</DetailRow>
                      <DetailRow label="Zip Code">{loc.zip || "N/A"}</DetailRow>
                      <DetailRow label="Country">{loc.country || "N/A"}</DetailRow>
                      {(loc.lat ?? loc.latitude) != null && (
                        <>
                          <DetailRow label="Latitude">{loc.lat ?? loc.latitude}</DetailRow>
                          <DetailRow label="Longitude">{loc.long ?? loc.longitude}</DetailRow>
                          <a
                            href={`https://www.google.com/maps?q=${loc.lat ?? loc.latitude},${
                              loc.long ?? loc.longitude
                            }`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Open in Google Maps
                          </a>
                        </>
                      )}
                    </>
                  ) : (
                    <p>Location information not available</p>
                  )
                ) : (
                  <>
                    {LOCATION_FIELDS.map((field) => (
                      <div className="mb-3" key={field}>
                        <CFormLabel htmlFor={`place-location-${field}`}>{field === "zip" ? "Zip Code" : humanizeEnum(field)}</CFormLabel>
                        <CFormInput id={`place-location-${field}`}
                          type="text"
                          value={formData.location?.[field] || ""}
                          onChange={(e) => handleNestedChange("location", field, e.target.value)}
                        />
                      </div>
                    ))}
                    <CRow>
                      <CCol xs={6} className="mb-3">
                        <CFormLabel htmlFor="place-latitude">Latitude</CFormLabel>
                        <CFormInput id="place-latitude"
                          type="number"
                          step="any"
                          value={formData.location?.lat ?? ""}
                          onChange={(e) => handleNestedChange("location", "lat", e.target.value)}
                        />
                      </CCol>
                      <CCol xs={6} className="mb-3">
                        <CFormLabel htmlFor="place-longitude">Longitude</CFormLabel>
                        <CFormInput id="place-longitude"
                          type="number"
                          step="any"
                          value={formData.location?.long ?? ""}
                          onChange={(e) => handleNestedChange("location", "long", e.target.value)}
                        />
                      </CCol>
                    </CRow>
                  </>
                )}
              </CCardBody>
            </CCard>
          </CCol>

          <CCol xs={12} md={6} className="mb-3">
            <CCard className="h-100">
              <CCardHeader>Attributes & Statistics</CCardHeader>
              <CCardBody>
                {!isEditMode ? (
                  <div className="mb-3">
                    <strong>Attributes:</strong>
                    {initialData.attributes && Object.keys(initialData.attributes).length > 0 ? (
                      <ul className="mt-2 mb-0">
                        {Object.entries(initialData.attributes).map(([k, v]) => (
                          <li key={k}>
                            {k}: {typeof v === "object" ? JSON.stringify(v) : String(v)}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      " None"
                    )}
                  </div>
                ) : (
                  <div className="mb-3">
                    <CFormLabel htmlFor="place-attributes">Attributes (JSON)</CFormLabel>
                    <CFormTextarea id="place-attributes"
                      value={formData.attributes}
                      onChange={(e) => handleInputChange("attributes", e.target.value)}
                      rows={6}
                      style={{ fontFamily: "monospace" }}
                      placeholder='{ "outdoorSeating": true }'
                    />
                  </div>
                )}
                <hr />
                {initialData.summary ? (
                  <>
                    <DetailRow label="Total Reviews">{initialData.summary.totalReviews || 0}</DetailRow>
                    <DetailRow label="Total Ratings">{initialData.summary.totalRatings || 0}</DetailRow>
                    <DetailRow label="Average Rating">{initialData.summary.rating || 0}</DetailRow>
                    <DetailRow label="Total Favourites">
                      {initialData.summary.totalFavourites || 0}
                    </DetailRow>
                  </>
                ) : (
                  <p className="mb-0">Summary information not available</p>
                )}
              </CCardBody>
            </CCard>
          </CCol>
        </CRow>

        {photos && photos.length > 0 && (
          <CRow className="mb-3">
            <CCol xs={12}>
              <CCard>
                <CCardHeader>Photos Gallery</CCardHeader>
                <CCardBody>
                  <CRow>
                    {photos.map((photo, idx) => (
                      <CCol xs={12} sm={6} md={4} lg={3} key={photo.url || idx} className="mb-3">
                        <div className="text-center">
                          <div className="mb-2" style={{ minHeight: 22 }}>
                            {photo.isProfile && (
                              <CBadge color="info" className="me-1">
                                Profile Photo
                              </CBadge>
                            )}
                          </div>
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
                          {isEditMode && (
                            <div className="mt-2 d-flex gap-2 justify-content-center">
                              {!photo.isProfile && (
                                <CButton
                                  size="sm"
                                  color="info"
                                  variant="outline"
                                  onClick={() => handleSetProfilePhoto(idx)}
                                >
                                  Make Profile
                                </CButton>
                              )}
                              <CButton
                                size="sm"
                                color="danger"
                                onClick={() => handlePhotoRemove(idx)}
                              >
                                Remove
                              </CButton>
                            </div>
                          )}
                        </div>
                      </CCol>
                    ))}
                  </CRow>
                </CCardBody>
              </CCard>
            </CCol>
          </CRow>
        )}

        <CRow>
          <CCol xs={12}>
            <CCard>
              <CCardHeader>Additional Information</CCardHeader>
              <CCardBody>
                <CRow>
                  <CCol xs={12} sm={6} md={4}>
                    <strong>Created At:</strong> {formatDate(initialData.createdAt)}
                  </CCol>
                  <CCol xs={12} sm={6} md={4}>
                    <strong>Updated At:</strong> {formatDate(initialData.updatedAt)}
                  </CCol>
                  <CCol xs={12} sm={6} md={4}>
                    <strong>Google Place ID:</strong> {initialData.googlePlaceId || "N/A"}
                  </CCol>
                </CRow>
              </CCardBody>
            </CCard>
          </CCol>
        </CRow>
      </CContainer>
    </>
  );
};

export default PlaceDetailPage;
