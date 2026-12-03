import { useEffect, useState } from "react";
import { INDIAN_CITIES } from "../Constants/IndianCities";
import { fetchAllCities } from "../Functions/Lookup/locationLookup";

/**
 * City names for search/autocomplete: starts with the bundled major-city list (instant, offline) and switches to the
 * full lookup list (all cities of every state) once it has loaded. Major cities stay first for better suggestions.
 */
export const useCityList = (country = "India") => {
  const [cities, setCities] = useState(INDIAN_CITIES);
  useEffect(() => {
    let active = true;
    fetchAllCities(country)
      .then((all) => {
        if (!active || !all.length) return;
        const majors = new Set(INDIAN_CITIES.map((c) => c.toLowerCase()));
        setCities([...new Set(INDIAN_CITIES), ...all.filter((c) => !majors.has(c.toLowerCase()))]);
      })
      .catch(() => {
        // keep the bundled list
      });
    return () => {
      active = false;
    };
  }, [country]);
  return cities;
};
