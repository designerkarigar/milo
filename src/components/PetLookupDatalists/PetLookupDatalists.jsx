import React, { useEffect, useState } from "react";
import { fetchPetBreeds, fetchPetTypes } from "../../utils/Functions/Pets/petLookupApi";

export const PET_TYPE_LIST_ID = "milo-pet-type-options";
export const PET_BREED_LIST_ID = "milo-pet-breed-options";

/**
 * <datalist>s with pet types and the breeds of `petType` (from /lookup). Point an input at them with
 * `list={PET_TYPE_LIST_ID}` / `list={PET_BREED_LIST_ID}` — suggestions only, users can still type anything.
 */
export const PetLookupDatalists = ({ petType }) => {
  const [types, setTypes] = useState([]);
  const [breeds, setBreeds] = useState([]);

  useEffect(() => {
    let active = true;
    fetchPetTypes().then((list) => active && setTypes(list));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchPetBreeds(petType).then((list) => active && setBreeds(list));
    return () => {
      active = false;
    };
  }, [petType]);

  return (
    <>
      <datalist id={PET_TYPE_LIST_ID}>
        {types.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
      <datalist id={PET_BREED_LIST_ID}>
        {breeds.map((b) => (
          <option key={b} value={b} />
        ))}
      </datalist>
    </>
  );
};

export default PetLookupDatalists;
