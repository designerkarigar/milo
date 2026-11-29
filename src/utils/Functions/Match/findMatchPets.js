import { apiClient, unwrapList } from "../Api/apiClient";

const isBlankParam = (value) =>
  value === null || value === undefined || (typeof value === "string" && value.trim() === "");

export const findMatchPets = async ({
  pageNo = 1,
  pageSize = 10,
  petType,
  gender,
  breed,
  age,
  weight,
}) => {
  const optionalParams = Object.entries({ petType, gender, breed, age, weight }).reduce(
    (acc, [key, value]) => (isBlankParam(value) ? acc : { ...acc, [key]: value }),
    {}
  );

  const response = await apiClient.get("/match/find", {
    params: {
      useQueryFilter: true,
      pageNo,
      pageSize,
      ...optionalParams,
    },
  });

  return unwrapList(response);
};
