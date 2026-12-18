import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { toast } from "react-toastify";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { getPetById } from "../../utils/Functions/Pets/getPetById";
import { FadeLoader } from "react-spinners";
import { StyledPetProfile } from "./styledComponent";
import defaultAvatar from "../../images/Default_pfp.svg.png";
import { readAvailableForAdoption } from "../../utils/Functions/Pets/petAdoptionField";
import { deletePet, isPetOwner, updatePetDetails } from "../../utils/Functions/Pets/petsApi";
import { ReportUserButton } from "../../components/ReportUser/ReportUserButton";
import { setMatchingDiscovery } from "../../utils/Functions/Match/matchApi";
import { useAuth } from "../../contexts/AuthContext";
import { LoginModal } from "../../components/LoginModal";
import { PetLookupDatalists, PET_BREED_LIST_ID, PET_TYPE_LIST_ID } from "../../components/PetLookupDatalists";
import { resolveS3UrlForDisplay } from "../../utils/Functions/Others/resolveS3Url";

const DETAIL_FIELDS = [
  { key: "petType", label: "Pet Type", listId: PET_TYPE_LIST_ID },
  { key: "breed", label: "Breed", listId: PET_BREED_LIST_ID },
  { key: "breedCategory", label: "Category" },
  { key: "origin", label: "Origin" },
  { key: "avgMass", label: "Average Mass" },
  { key: "lifespan", label: "Lifespan" },
];

const DetailRow = ({
  label,
  value,
  isEditing,
  canEdit,
  onStartEdit,
  onChange,
  listId,
}) => (
  <div className="detail-row">
    <span>{label}</span>
    <div className="detail-row-right">
      {isEditing ? (
        <input value={value || ""} onChange={onChange} className="detail-input" list={listId} aria-label={label} />
      ) : (
        <strong>{value || "—"}</strong>
      )}
      {canEdit && !isEditing ? (
        <button type="button" className="edit-btn" onClick={onStartEdit} aria-label={`Edit ${label}`}>
          ✎
        </button>
      ) : null}
    </div>
  </div>
);

const BooleanDetailRow = ({
  label,
  value,
  isEditing,
  canEdit,
  onStartEdit,
  onChange,
}) => (
  <div className="detail-row">
    <span>{label}</span>
    <div className="detail-row-right">
      {isEditing ? (
        <select
          aria-label={label}
          value={value ? "yes" : "no"}
          onChange={(event) => onChange(event.target.value === "yes")}
          className="detail-input"
        >
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </select>
      ) : (
        <strong>{value ? "Yes" : "No"}</strong>
      )}
      {canEdit && !isEditing ? (
        <button type="button" className="edit-btn" onClick={onStartEdit} aria-label={`Edit ${label}`}>
          ✎
        </button>
      ) : null}
    </div>
  </div>
);

export const PetProfilePage = () => {
  const { petId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser } = useAuth();
  const [loginOpen, setLoginOpen] = useState(false);
  const [pet, setPet] = useState(null);
  // Editable only by the owner; navigation state can force read-only (e.g. opened from matching).
  const isReadOnly = !!location.state?.readOnly || !isPetOwner(pet);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [ownerBusy, setOwnerBusy] = useState("");
  const [editableFields, setEditableFields] = useState({});
  const [manualValues, setManualValues] = useState({
    name: "",
    petType: "",
    breed: "",
    breedCategory: "",
    origin: "",
    avgMass: "",
    lifespan: "",
    description: "",
    availableForAdoption: false,
  });

  const fetchPetDetails = useCallback(async () => {
    if (!currentUser) {
      // Pet profiles are only readable when signed in; shared / notification links show a sign-in prompt instead.
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const data = await getPetById(petId);
      setPet(data);
      setManualValues({
        name: data?.name || "",
        petType: data?.petType || "",
        breed: data?.breed || "",
        breedCategory: data?.breedCategory || "",
        origin: data?.origin || "",
        avgMass: data?.avgMass || "",
        lifespan: data?.lifespan || "",
        description: data?.description || data?.info || "",
        availableForAdoption: readAvailableForAdoption(data),
      });
      setLoading(false);
    } catch (error) {
      console.error("Error fetching pet details:", error);
      setLoading(false);
    }
  }, [petId, currentUser]);

  useEffect(() => {
    fetchPetDetails();
  }, [fetchPetDetails]);

  const profileImage = useMemo(() => {
    if (!pet) return defaultAvatar;
    if (pet.profilePhoto) return resolveS3UrlForDisplay(pet.profilePhoto);
    if (Array.isArray(pet.photos) && pet.photos.length > 0) {
      const firstPhoto = pet.photos[0];
      const url = typeof firstPhoto === "string" ? firstPhoto : firstPhoto?.url;
      return url ? resolveS3UrlForDisplay(url) : defaultAvatar;
    }
    return defaultAvatar;
  }, [pet]);

  const handleSave = async () => {
    if (!petId || !pet) return;
    setSaving(true);
    setSaveError("");

    try {
      const values = { ...manualValues, info: manualValues.description };
      const savedPet = await updatePetDetails(petId, values);
      setPet((prev) => ({ ...prev, ...values, ...(savedPet && typeof savedPet === "object" ? savedPet : {}) }));
      setEditableFields({});
      toast.success("Pet details saved.");
      navigate("/my-pets");
    } catch (error) {
      setSaveError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const discoveryEnabled = pet?.matchingDiscoveryEnabled === true;

  const toggleDiscovery = async () => {
    const next = !discoveryEnabled;
    setOwnerBusy("discovery");
    try {
      await setMatchingDiscovery(petId, next);
      setPet((prev) => ({ ...prev, matchingDiscoveryEnabled: next }));
      toast.success(next ? "Your pet now appears in matching." : "Your pet is hidden from matching.");
    } catch (error) {
      // "already have same preference" → our copy was stale; re-read the pet instead of erroring.
      if (/same preference/i.test(error.message)) await fetchPetDetails();
      else toast.error(error.message);
    } finally {
      setOwnerBusy("");
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete ${manualValues.name || "this pet"}? This removes the profile and can't be undone.`)) return;
    setOwnerBusy("delete");
    try {
      await deletePet(petId);
      toast.success("Pet deleted.");
      navigate("/my-pets", { replace: true });
    } catch (error) {
      toast.error(error.message);
      setOwnerBusy("");
    }
  };

  if (loading) {
    return (
      <>
        <div style={{ backgroundColor: "#0066ba" }}>
          <Navbar />
        </div>
        <StyledPetProfile>
          <div className="loading-container">
            <FadeLoader color="#f06a8a" />
          </div>
        </StyledPetProfile>
        <Footer />
      </>
    );
  }

  if (!currentUser) {
    return (
      <>
        <div style={{ backgroundColor: "#0066ba" }}>
          <Navbar />
        </div>
        <StyledPetProfile>
          <div className="error-container">
            <h1>Sign in to see this pet</h1>
            <p>Pet profiles are visible to Milo members.</p>
            <button type="button" onClick={() => setLoginOpen(true)} className="back-button">
              Sign in
            </button>
          </div>
        </StyledPetProfile>
        <LoginModal isOpen={loginOpen} onClose={() => setLoginOpen(false)} />
        <Footer />
      </>
    );
  }

  if (!pet) {
    return (
      <>
        <div style={{ backgroundColor: "#0066ba" }}>
          <Navbar />
        </div>
        <StyledPetProfile>
          <div className="error-container">
            <h2>Pet not found</h2>
            <button onClick={() => navigate("/my-pets")} className="back-button">
              Back to My Pets
            </button>
          </div>
        </StyledPetProfile>
        <Footer />
      </>
    );
  }

  return (
    <>
      <div style={{ backgroundColor: "#0066ba" }}>
        <Navbar />
      </div>
      <StyledPetProfile>
        <div className="container">
          <div className="header-row">
            <div className="name-row">
              {!isReadOnly && editableFields.name ? (
                <input
                  className="name-input"
                  aria-label="Pet name"
                  value={manualValues.name}
                  onChange={(event) =>
                    setManualValues((prev) => ({ ...prev, name: event.target.value }))
                  }
                />
              ) : (
                <h1>{manualValues.name || "Your Pet"}</h1>
              )}
              {isReadOnly || editableFields.name ? null : (
                <button
                  type="button"
                  className="edit-btn"
                  aria-label="Edit name"
                  onClick={() => setEditableFields((prev) => ({ ...prev, name: true }))}
                >
                  ✎
                </button>
              )}
            </div>
            <p>Pet details ready</p>
          </div>

          <div className="profile-grid">
            <div className="photo-card">
              <img
                src={profileImage}
                alt={manualValues.name || "Pet"}
                onError={(event) => {
                  event.target.src = defaultAvatar;
                }}
              />
            </div>

            <div className="details-card">
              {!isReadOnly ? <PetLookupDatalists petType={manualValues.petType} /> : null}
              {DETAIL_FIELDS.map((field) => (
                <DetailRow
                  key={field.key}
                  label={field.label}
                  listId={field.listId}
                  value={manualValues[field.key]}
                  isEditing={!isReadOnly && !!editableFields[field.key]}
                  canEdit={!isReadOnly}
                  onStartEdit={() =>
                    setEditableFields((prev) => ({ ...prev, [field.key]: true }))
                  }
                  onChange={(event) =>
                    setManualValues((prev) => ({ ...prev, [field.key]: event.target.value }))
                  }
                />
              ))}

              <BooleanDetailRow
                label="Available for Adoption"
                value={manualValues.availableForAdoption}
                isEditing={!isReadOnly && !!editableFields.availableForAdoption}
                canEdit={!isReadOnly}
                onStartEdit={() =>
                  setEditableFields((prev) => ({ ...prev, availableForAdoption: true }))
                }
                onChange={(nextValue) =>
                  setManualValues((prev) => ({ ...prev, availableForAdoption: nextValue }))
                }
              />

              <div className="detail-row">
                <span>Show in matching</span>
                <div className="detail-row-right">
                  <strong>{discoveryEnabled ? "Yes" : "No"}</strong>
                  {!isReadOnly ? (
                    <button
                      type="button"
                      className="edit-btn"
                      onClick={toggleDiscovery}
                      disabled={Boolean(ownerBusy)}
                      aria-label={discoveryEnabled ? "Hide from matching" : "Show in matching"}
                      title={discoveryEnabled ? "Hide from matching" : "Show in matching"}
                    >
                      {ownerBusy === "discovery" ? "…" : discoveryEnabled ? "Hide" : "Show"}
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          </div>

          <div className="info-card">
            <h2>About {manualValues.name || "your pet"}</h2>
            <div className="about-editor">
              {!isReadOnly && !editableFields.description ? (
                <button
                  type="button"
                  className="edit-btn"
                  aria-label="Edit about"
                  onClick={() =>
                    setEditableFields((prev) => ({ ...prev, description: true }))
                  }
                >
                  ✎
                </button>
              ) : null}
              {!isReadOnly && editableFields.description ? (
                <textarea
                  aria-label="About"
                  value={manualValues.description}
                  onChange={(event) =>
                    setManualValues((prev) => ({
                      ...prev,
                      description: event.target.value,
                    }))
                  }
                  placeholder={`Write about ${manualValues.name || "your pet"}`}
                />
              ) : (
                <p>{manualValues.description || "Tap pencil icon to add details."}</p>
              )}
            </div>
          </div>

          {saveError ? <p className="error-line">{saveError}</p> : null}
          <div className="actions-row">
            {!isReadOnly ? (
              <button
                type="button"
                className="save-btn"
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? "Saving..." : "Save"}
              </button>
            ) : null}
            <button
              type="button"
              className="back-button"
              onClick={() => (isReadOnly ? navigate(-1) : navigate("/my-pets"))}
            >
              Back
            </button>
            {!isReadOnly ? (
              <button
                type="button"
                className="back-button delete-pet-btn"
                style={{ color: "#b91c1c", borderColor: "#fecaca" }}
                onClick={handleDelete}
                disabled={Boolean(ownerBusy) || saving}
              >
                {ownerBusy === "delete" ? "Deleting…" : "Delete pet"}
              </button>
            ) : null}
            {!isPetOwner(pet) ? <ReportUserButton userName={pet?.userName} displayName="this pet's owner" className="back-button" label="Report owner" /> : null}
          </div>
        </div>
      </StyledPetProfile>
      <Footer />
    </>
  );
};

export default PetProfilePage;

