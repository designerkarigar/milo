import React, { useState } from "react";
import { toast } from "react-toastify";
import { LocationFields } from "../Profile/LocationFields";
import { LISTING_TYPES, WEEK_DAYS, optionLabel, optionValue } from "../../utils/Functions/Listings/listingsApi";
import { uploadPetImageToFirebase } from "../../utils/Functions/Pets/uploadPetImageToFirebase";
import { resolveS3Url } from "../../utils/Functions/Others/resolveS3Url";

const MAX_PHOTOS = 6;

const Field = ({ field, value, onChange, error, idPrefix }) => {
  const id = `${idPrefix}-${field.key}`;
  const common = { id, "aria-invalid": Boolean(error) };
  let control;
  if (field.type === "textarea") control = <textarea {...common} rows={3} value={value} onChange={(e) => onChange(e.target.value)} />;
  else if (field.type === "select")
    control = (
      <select {...common} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose…</option>
        {field.options.map((o) => (
          <option key={optionValue(o)} value={optionValue(o)}>
            {optionLabel(o)}
          </option>
        ))}
      </select>
    );
  else if (field.type === "multi")
    return (
      <fieldset className="pf-field wide" style={{ border: "none", padding: 0, margin: 0 }}>
        <legend style={{ fontWeight: 700, marginBottom: 6 }}>{field.label}</legend>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {field.options.map((o) => {
            const v = optionValue(o);
            const on = (value || []).includes(v);
            return (
              <button key={v} type="button" className={`pf-chip ${on ? "active" : ""}`} aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== v) : [...(value || []), v])}>
                {optionLabel(o)}
              </button>
            );
          })}
        </div>
      </fieldset>
    );
  else if (field.type === "yesno")
    control = (
      <select {...common} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Not specified</option>
        <option value="Yes">Yes</option>
        <option value="No">No</option>
      </select>
    );
  else if (field.type === "bool")
    return (
      <label className="pf-field wide" htmlFor={id} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <input id={id} type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
        <span>{field.label}</span>
      </label>
    );
  else if (field.type === "days")
    return (
      <fieldset className="pf-field wide" style={{ border: "none", padding: 0, margin: 0 }}>
        <legend style={{ fontWeight: 700, marginBottom: 6 }}>{field.label}</legend>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {WEEK_DAYS.map((d) => {
            const on = (value || []).includes(d);
            return (
              <button key={d} type="button" className={`pf-chip ${on ? "active" : ""}`} aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== d) : [...(value || []), d])}>
                {d.slice(0, 3)}
              </button>
            );
          })}
        </div>
      </fieldset>
    );
  else if (field.type === "hours")
    return (
      <fieldset className="pf-field wide" style={{ border: "none", padding: 0, margin: 0 }}>
        <legend style={{ fontWeight: 700, marginBottom: 6 }}>{field.label}</legend>
        {(value || []).map((slot, i) => (
          <div key={i} style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
            <input type="time" aria-label={`Slot ${i + 1} from`} value={slot.from} onChange={(e) => onChange(value.map((s, j) => (j === i ? { ...s, from: e.target.value } : s)))} />
            <span>to</span>
            <input type="time" aria-label={`Slot ${i + 1} to`} value={slot.to} onChange={(e) => onChange(value.map((s, j) => (j === i ? { ...s, to: e.target.value } : s)))} />
            <button type="button" className="pf-link" onClick={() => onChange(value.filter((_, j) => j !== i))}>
              Remove
            </button>
          </div>
        ))}
        <button type="button" className="pf-btn ghost" onClick={() => onChange([...(value || []), { from: "09:00", to: "18:00" }])}>
          + Add hours
        </button>
        {error ? <em className="pf-error">{error}</em> : null}
      </fieldset>
    );
  else control = <input {...common} type={field.type === "number" ? "number" : field.type === "email" ? "email" : field.type === "tel" ? "tel" : "text"} value={value} onChange={(e) => onChange(e.target.value)} />;

  return (
    <label className={`pf-field ${field.type === "textarea" || field.type === "tags" ? "wide" : ""}`} htmlFor={id}>
      <span>
        {field.label}
        {field.required ? " *" : ""}
      </span>
      {control}
      {field.hint ? <small className="pf-hint">{field.hint}</small> : null}
      {error ? <em className="pf-error">{error}</em> : null}
    </label>
  );
};

/** Type-driven listing form (create + edit). Controlled: `form` / `onChange(next)`. */
export const ListingForm = ({ type, form, onChange, errors = {}, currentUser, idPrefix = "lst", editing = false }) => {
  const [uploading, setUploading] = useState(false);
  const config = LISTING_TYPES[type];
  const set = (key, value) => onChange({ ...form, [key]: value });
  const photos = form.photos || [];

  const addPhotos = async (files) => {
    const room = MAX_PHOTOS - photos.length;
    const picked = [...files].filter((f) => f.type.startsWith("image/")).slice(0, Math.max(0, room));
    if (!picked.length) return;
    setUploading(true);
    try {
      const urls = [];
      for (const file of picked) urls.push(await uploadPetImageToFirebase({ file, currentUser }));
      onChange({ ...form, photos: [...photos, ...urls.map((url) => ({ url }))] });
    } catch (error) {
      toast.error(error.message || "Photo upload failed.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <div className="pf-grid">
        {config.fields
          .filter((field) => editing || !field.editOnly)
          .map((field) => (
            <Field key={field.key} field={field} value={form[field.key] ?? ""} onChange={(v) => set(field.key, v)} error={errors[field.key]} idPrefix={idPrefix} />
          ))}
      </div>
      <h3 className="pf-subhead">Location</h3>
      <LocationFields idPrefix={`${idPrefix}-loc`} value={{ address: "", city: "", state: "", zip: "", country: "", lat: "", long: "", ...form.location }} onChange={(location) => set("location", location)} errors={errors} required={["city"]} />
      <h3 className="pf-subhead">Photos</h3>
      <p className="pf-hint">The first photo is used as the cover. Up to {MAX_PHOTOS}.</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 8 }}>
        {photos.map((p, i) => (
          <div key={p.url} style={{ position: "relative" }}>
            <img src={resolveS3Url(p.url)} alt={i === 0 ? "Cover" : `Photo ${i + 1}`} style={{ width: 96, height: 96, objectFit: "cover", borderRadius: 12 }} />
            <button type="button" className="pf-link" style={{ display: "block" }} onClick={() => set("photos", photos.filter((_, j) => j !== i))}>
              Remove
            </button>
          </div>
        ))}
        {photos.length < MAX_PHOTOS ? (
          <label className="pf-btn ghost" style={{ alignSelf: "center" }}>
            {uploading ? "Uploading…" : "+ Add photos"}
            <input type="file" accept="image/*" multiple hidden disabled={uploading} onChange={(e) => addPhotos(e.target.files)} />
          </label>
        ) : null}
      </div>
    </>
  );
};

export default ListingForm;
