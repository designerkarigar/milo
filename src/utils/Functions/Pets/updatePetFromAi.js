import { apiClient, unwrapRecord } from "../Api/apiClient";

/** PUT /pets/:uid with AI-detected + user-edited details. Location is left unchanged. */
export const updatePetFromAi = async ({ uid, name, imageUrl, aiData = {} }) => {
  if (!uid) {
    throw new Error("Missing pet uid");
  }

  const payload = {
    name,
    photos: [
      {
        isProfile: true,
        url: imageUrl,
      },
    ],
    petType: aiData.petType || "",
    breed: aiData.breed || "",
    breedCategory: aiData.breedCategory || "",
    origin: aiData.origin || "",
    avgMass: aiData.avgMass || "",
    lifespan: aiData.lifespan || "",
    description: aiData.description || "",
    diet: aiData.diet || "",
    careTips: aiData.careTips || "",
    specialTraits: aiData.specialTraits || "",
    images: Array.isArray(aiData.images) ? aiData.images : [],
    mostSimilarTraits: Array.isArray(aiData.mostSimilarTraits)
      ? aiData.mostSimilarTraits
      : [],
  };

  const response = await apiClient.put(`/pets/${encodeURIComponent(uid)}`, payload);
  return unwrapRecord(response);
};
