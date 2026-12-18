import React, { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { StyledProfile } from "./styledComponent";
import { LocationFields } from "./LocationFields";
import { AddressesSection } from "./AddressesSection";
import { DeleteAccountSection } from "./DeleteAccountSection";
import { toLocationForm, validateProfile } from "./profileValidation";
import { useRequireLogin } from "../../utils/hooks/useRequireLogin";
import { loggedInUser } from "../../utils/Functions/Users/loggedInUser";
import { updateMyProfile, updateMyProfilePhoto } from "../../utils/Functions/Users/profileApi";
import { IMAGE_ACCEPT, imageFileProblem, imageFileToJpegBase64 } from "../../utils/Functions/Others/imageFile";
import { resolveS3UrlForDisplay } from "../../utils/Functions/Others/resolveS3Url";

const toForm = (user) => ({
  firstName: user?.firstName || "",
  lastName: user?.lastName || "",
  mobile: user?.mobile || "",
  about: user?.about || "",
  location: toLocationForm(user?.location),
});

/** /profile — edit my profile (name, phone, about, location) and manage saved addresses. */
export const Profile = () => {
  const currentUser = useRequireLogin();
  const [user, setUser] = useState(null);
  const [form, setForm] = useState(toForm(null));
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  // The stored path stays "<user>/user/profile" on every upload, so show the new image locally rather than a cached copy.
  const [photoPreview, setPhotoPreview] = useState("");
  const photoInput = useRef(null);

  useEffect(() => {
    if (!currentUser) return;
    let active = true;
    loggedInUser()
      .then((record) => {
        if (!active) return;
        setUser(record);
        setForm(toForm(record));
      })
      .catch(() => active && setLoadError("We couldn't load your profile. Please refresh the page."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [currentUser]);

  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));
  const dirty = user ? JSON.stringify(form) !== JSON.stringify(toForm(user)) : false;

  const save = async (event) => {
    event.preventDefault();
    const found = validateProfile(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      await updateMyProfile(form);
      const fresh = await loggedInUser().catch(() => null);
      const next = fresh || { ...user, ...form };
      setUser(next);
      setForm(toForm(next));
      toast.success("Profile saved.");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  const changePhoto = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const problem = imageFileProblem(file);
    if (problem) {
      toast.error(problem);
      return;
    }
    setPhotoBusy(true);
    try {
      const { base64, contentType } = await imageFileToJpegBase64(file, { maxSide: 512 });
      await updateMyProfilePhoto(user?.photos, base64, contentType);
      setPhotoPreview(`data:${contentType};base64,${base64}`);
      const fresh = await loggedInUser().catch(() => null);
      if (fresh) setUser(fresh);
      toast.success("Profile photo updated.");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setPhotoBusy(false);
    }
  };

  // Reads return the profile photo as `profilePhoto`; `photos[]` holds only the other photos.
  const photo = photoPreview || resolveS3UrlForDisplay(user?.profilePhoto || user?.photos?.[0]?.url);
  const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.userName || "";

  return (
    <>
      <StyledProfile>
        <div className="pf-top">
          <Navbar />
          <div className="pf-banner">
            <h1>My profile</h1>
            <p>Keep your details up to date so people can reach you about your pets.</p>
          </div>
        </div>

        <div className="pf-content">
          {loading ? (
            <div className="pf-empty">Loading…</div>
          ) : loadError ? (
            <div className="pf-empty">{loadError}</div>
          ) : (
            <>
              <section className="pf-section" aria-labelledby="pf-details-title">
                <div className="pf-identity">
                  {photo ? <img src={photo} alt="" className="pf-avatar" /> : <div className="pf-avatar placeholder">{(displayName || "U").charAt(0).toUpperCase()}</div>}
                  <div>
                    <h2 id="pf-details-title">{displayName}</h2>
                    {user?.email ? <p className="pf-hint">{user.email}</p> : null}
                    <input ref={photoInput} type="file" accept={IMAGE_ACCEPT} onChange={changePhoto} hidden aria-hidden="true" tabIndex={-1} />
                    <button type="button" className="pf-btn ghost pf-photo-btn" onClick={() => photoInput.current?.click()} disabled={photoBusy}>
                      {photoBusy ? "Uploading…" : photo ? "Change photo" : "Add photo"}
                    </button>
                  </div>
                </div>

                <form className="pf-card" onSubmit={save} noValidate>
                  <div className="pf-grid">
                    <label className="pf-field" htmlFor="pf-firstName">
                      <span>First name *</span>
                      <input id="pf-firstName" value={form.firstName} onChange={(e) => set("firstName", e.target.value)} aria-invalid={Boolean(errors.firstName)} />
                      {errors.firstName ? <em className="pf-error">{errors.firstName}</em> : null}
                    </label>
                    <label className="pf-field" htmlFor="pf-lastName">
                      <span>Last name</span>
                      <input id="pf-lastName" value={form.lastName} onChange={(e) => set("lastName", e.target.value)} />
                    </label>
                    <label className="pf-field" htmlFor="pf-mobile">
                      <span>Phone</span>
                      <input id="pf-mobile" type="tel" value={form.mobile} placeholder="+91 98765 43210" onChange={(e) => set("mobile", e.target.value)} aria-invalid={Boolean(errors.mobile)} />
                      {errors.mobile ? <em className="pf-error">{errors.mobile}</em> : null}
                    </label>
                    <label className="pf-field wide" htmlFor="pf-about">
                      <span>About you</span>
                      <textarea id="pf-about" rows={3} maxLength={500} value={form.about} onChange={(e) => set("about", e.target.value)} aria-invalid={Boolean(errors.about)} />
                      {errors.about ? <em className="pf-error">{errors.about}</em> : null}
                    </label>
                  </div>
                  <h3 className="pf-subhead">Location</h3>
                  <p className="pf-hint">New pets you add use this location by default.</p>
                  <LocationFields idPrefix="pf-loc" value={form.location} onChange={(location) => set("location", location)} />
                  <div className="pf-actions">
                    <button type="submit" className="pf-btn primary" disabled={saving || !dirty}>
                      {saving ? "Saving…" : "Save profile"}
                    </button>
                    {dirty ? (
                      <button type="button" className="pf-btn ghost" onClick={() => { setForm(toForm(user)); setErrors({}); }} disabled={saving}>
                        Discard changes
                      </button>
                    ) : null}
                  </div>
                </form>
              </section>

              <AddressesSection />
              <DeleteAccountSection />
            </>
          )}
        </div>
      </StyledProfile>
      <Footer />
    </>
  );
};

export default Profile;
