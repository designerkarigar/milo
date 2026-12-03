import React, { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { LocationFields } from "./LocationFields";
import { EMPTY_LOCATION, formatLocation, toLocationForm, validateAddress } from "./profileValidation";
import { addAddress, deleteAddress, fetchMyAddresses, updateAddress } from "../../utils/Functions/Addresses/addressesApi";

const NAME_PRESETS = ["Home", "Work", "Other"];
const REQUIRED = ["city", "state", "country"];

/** Saved addresses: list, add (name + location), edit location, delete. */
export const AddressesSection = () => {
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState(null); // null | { kind: "add" } | { kind: "edit", name }
  const [draft, setDraft] = useState({ name: "", location: EMPTY_LOCATION });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setAddresses(await fetchMyAddresses());
    } catch {
      toast.error("We couldn't load your addresses.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const startAdd = () => {
    const taken = addresses.map((a) => a.name.toLowerCase());
    setDraft({ name: NAME_PRESETS.find((p) => !taken.includes(p.toLowerCase())) || "", location: EMPTY_LOCATION });
    setErrors({});
    setMode({ kind: "add" });
  };

  const startEdit = (address) => {
    setDraft({ name: address.name, location: toLocationForm(address.location) });
    setErrors({});
    setMode({ kind: "edit", name: address.name });
  };

  const cancel = () => {
    setMode(null);
    setErrors({});
  };

  const save = async (event) => {
    event.preventDefault();
    const otherNames = addresses.map((a) => a.name).filter((n) => mode.kind === "add" || n !== mode.name);
    const found = validateAddress(draft, mode.kind === "add" ? otherNames : []);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      if (mode.kind === "add") await addAddress(draft);
      else await updateAddress(mode.name, draft.location);
      toast.success(mode.kind === "add" ? "Address added." : "Address updated.");
      setMode(null);
      await load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (address) => {
    if (!window.confirm(`Delete the address "${address.name}"?`)) return;
    setBusy(true);
    try {
      await deleteAddress(address.name);
      toast.success("Address deleted.");
      if (mode?.kind === "edit" && mode.name === address.name) setMode(null);
      await load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  const form = mode ? (
    <form className="pf-card pf-address-form" onSubmit={save} noValidate>
      {mode.kind === "add" ? (
        <label className="pf-field wide" htmlFor="addr-name">
          <span>Name *</span>
          <div className="pf-presets">
            {NAME_PRESETS.map((p) => (
              <button key={p} type="button" className={`pf-chip ${draft.name === p ? "active" : ""}`} onClick={() => setDraft({ ...draft, name: p })}>
                {p}
              </button>
            ))}
          </div>
          <input id="addr-name" value={draft.name} maxLength={40} onChange={(e) => setDraft({ ...draft, name: e.target.value })} aria-invalid={Boolean(errors.name)} />
          {errors.name ? <em className="pf-error">{errors.name}</em> : null}
        </label>
      ) : (
        <h3 className="pf-address-title">Edit “{mode.name}”</h3>
      )}
      <LocationFields idPrefix="addr" value={draft.location} onChange={(location) => setDraft({ ...draft, location })} errors={errors} required={REQUIRED} />
      <div className="pf-actions">
        <button type="submit" className="pf-btn primary" disabled={busy}>
          {busy ? "Saving…" : mode.kind === "add" ? "Add address" : "Save address"}
        </button>
        <button type="button" className="pf-btn ghost" onClick={cancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  ) : null;

  return (
    <section className="pf-section" aria-labelledby="pf-addresses-title">
      <div className="pf-section-head">
        <h2 id="pf-addresses-title">My addresses</h2>
        {!mode ? (
          <button type="button" className="pf-btn primary" onClick={startAdd}>
            + Add address
          </button>
        ) : null}
      </div>
      <p className="pf-hint">We'll alert you when a pet goes missing near one of your addresses.</p>

      {mode?.kind === "add" ? form : null}

      {loading ? (
        <div className="pf-empty">Loading…</div>
      ) : addresses.length === 0 && !mode ? (
        <div className="pf-empty">No saved addresses yet.</div>
      ) : (
        addresses.map((address) =>
          mode?.kind === "edit" && mode.name === address.name ? (
            <React.Fragment key={address.name}>{form}</React.Fragment>
          ) : (
            <div className="pf-card pf-address" key={address.name}>
              <div>
                <h3 className="pf-address-title">{address.name}</h3>
                <p className="pf-address-text">{formatLocation(address.location) || "No location details"}</p>
              </div>
              <div className="pf-address-actions">
                <button type="button" className="pf-btn ghost" onClick={() => startEdit(address)} disabled={busy || Boolean(mode)}>
                  Edit
                </button>
                <button type="button" className="pf-btn danger" onClick={() => remove(address)} disabled={busy}>
                  Delete
                </button>
              </div>
            </div>
          )
        )
      )}
    </section>
  );
};

export default AddressesSection;
