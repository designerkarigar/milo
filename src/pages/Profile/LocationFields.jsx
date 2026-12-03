import React, { useEffect, useState } from "react";
import { getCurrentCoordinates } from "../../utils/Functions/Others/getCurrentCoordinates";
import { fetchCities, fetchCountries, fetchStates } from "../../utils/Functions/Lookup/locationLookup";

/** Case-insensitive match of typed text against a known list ("" when unknown). */
export const knownName = (list, typed) => list.find((n) => n.toLowerCase() === String(typed || "").trim().toLowerCase()) || "";

/**
 * Country → state → city suggestions from the lookup API (free text still allowed). States load once the typed country
 * is a known one, cities once the typed state is known; failures just mean no suggestions.
 */
const useLocationSuggestions = (country, state) => {
  const [lists, setLists] = useState({ country: [], state: [], city: [] });
  useEffect(() => {
    let active = true;
    fetchCountries()
      .then((country) => active && setLists((l) => ({ ...l, country })))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const knownCountry = knownName(lists.country, country);
  useEffect(() => {
    let active = true;
    if (!knownCountry) {
      setLists((l) => ({ ...l, state: [], city: [] }));
      return undefined;
    }
    fetchStates(knownCountry)
      .then((states) => active && setLists((l) => ({ ...l, state: states })))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [knownCountry]);
  const knownState = knownName(lists.state, state);
  useEffect(() => {
    let active = true;
    if (!knownCountry || !knownState) {
      setLists((l) => ({ ...l, city: [] }));
      return undefined;
    }
    fetchCities(knownCountry, knownState)
      .then((cities) => active && setLists((l) => ({ ...l, city: cities })))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [knownCountry, knownState]);
  return lists;
};

const FIELDS = [
  { key: "address", label: "Address", placeholder: "House / street / area", wide: true },
  { key: "city", label: "City", placeholder: "City" },
  { key: "state", label: "State", placeholder: "State" },
  { key: "zip", label: "PIN / ZIP", placeholder: "PIN code" },
  { key: "country", label: "Country", placeholder: "Country" },
];

/**
 * Controlled location form. `required` marks fields with a *; `errors` shows per-field messages.
 * "Use my current location" asks the browser for coordinates only when clicked.
 */
export const LocationFields = ({ idPrefix, value, onChange, errors = {}, required = [] }) => {
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState("");
  const suggestions = useLocationSuggestions(value.country, value.state);
  const set = (key, v) => onChange({ ...value, [key]: v });
  const hasCoords = value.lat !== "" && value.long !== "" && value.lat !== undefined && value.long !== undefined;

  const useMyLocation = async () => {
    setLocating(true);
    setLocateError("");
    try {
      const { lat, long } = await getCurrentCoordinates();
      onChange({ ...value, lat, long });
    } catch (error) {
      setLocateError(error.message);
    } finally {
      setLocating(false);
    }
  };

  return (
    <div className="pf-location">
      {FIELDS.map((f) => (
        <label key={f.key} className={`pf-field ${f.wide ? "wide" : ""}`} htmlFor={`${idPrefix}-${f.key}`}>
          <span>
            {f.label}
            {required.includes(f.key) ? " *" : ""}
          </span>
          <input
            id={`${idPrefix}-${f.key}`}
            value={value[f.key] ?? ""}
            placeholder={f.placeholder}
            onChange={(e) => set(f.key, e.target.value)}
            aria-invalid={Boolean(errors[f.key])}
            list={suggestions[f.key]?.length ? `${idPrefix}-${f.key}-options` : undefined}
            autoComplete="off"
          />
          {suggestions[f.key]?.length ? (
            <datalist id={`${idPrefix}-${f.key}-options`}>
              {suggestions[f.key].map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          ) : null}
          {errors[f.key] ? <em className="pf-error">{errors[f.key]}</em> : null}
        </label>
      ))}
      <div className="pf-coords wide">
        <button type="button" className="pf-btn ghost" onClick={useMyLocation} disabled={locating}>
          {locating ? "Locating…" : hasCoords ? "Update map location" : "Use my current location"}
        </button>
        {hasCoords ? (
          <span className="pf-hint">
            Map location saved ({Number(value.lat).toFixed(4)}, {Number(value.long).toFixed(4)}){" "}
            <button type="button" className="pf-link" onClick={() => onChange({ ...value, lat: "", long: "" })}>
              Remove
            </button>
          </span>
        ) : (
          <span className="pf-hint">Optional — helps show you what's nearby.</span>
        )}
        {locateError ? <em className="pf-error">{locateError}</em> : null}
      </div>
    </div>
  );
};

export default LocationFields;
