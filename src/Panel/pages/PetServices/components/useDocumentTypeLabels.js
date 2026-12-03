import { useEffect, useState } from "react";
import { listDocumentTypes } from "../../../../utils/Functions/PetServices/petServicesApi";

let cache = null; // Promise<{ [code]: label }> for this page load

/** Document type code → label (falls back to the code while loading or on error). */
const useDocumentTypeLabels = () => {
  const [labels, setLabels] = useState({});
  useEffect(() => {
    let alive = true;
    if (!cache) {
      cache = listDocumentTypes()
        .then((types) => Object.fromEntries(types.map((t) => [t.code, t.label])))
        .catch(() => {
          cache = null;
          return {};
        });
    }
    cache.then((map) => alive && setLabels(map));
    return () => {
      alive = false;
    };
  }, []);
  return labels;
};

export default useDocumentTypeLabels;
