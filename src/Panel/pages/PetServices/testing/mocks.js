/* eslint-env jest */
// Module mocks shared by the pet-services tests. Use from a test file as
//   jest.mock("<path>/utils/Functions/Api/apiClient", () => require("<path>/testing/mocks").apiClientMock());
//   jest.mock("<path>/utils/Functions/PetServices/petServicesApi", () => require("<path>/testing/mocks").petServicesApiMock());
//   jest.mock("react-toastify", () => require("<path>/testing/mocks").toastMock());
// CRA's Jest runs with resetMocks: true, so set return values in each test (or a beforeEach), never in these factories.

/** apiClient without axios/auth (the real one pulls in Firebase). Network helpers behave like the real ones. */
export const apiClientMock = () => ({
  apiClient: { get: jest.fn(), put: jest.fn(), post: jest.fn(), delete: jest.fn() },
  responseBody: (response) => response?.data?.response ?? response?.data ?? null,
  unwrapRecord: (response) => (response?.data?.response ?? response?.data ?? null)?.record ?? null,
  apiErrorMessage: (err, fallback) => err?.response?.data?.response?.message || err?.response?.data?.message || err?.message || fallback,
  isMissingGatewayRoute: (err) => err?.response?.status === 403 && /missing authentication token/i.test(String(err?.response?.data?.message || "")),
  assertOk: (r) => r,
});

// Pure parts of petServicesApi that screens rely on; every network call becomes a jest.fn().
const PURE_EXPORTS = new Set(["PetServiceError", "ENTITY_TYPES", "PET_SERVICES_ACTION_METHODS", "cleanParams", "queueQuery", "requirementsKey", "isVersionConflict"]);

/** petServicesApi with real constants/pure helpers and jest.fn() for every request function. Needs apiClient mocked. */
export const petServicesApiMock = () => {
  const actual = jest.requireActual("../../../../utils/Functions/PetServices/petServicesApi");
  return Object.fromEntries(Object.entries(actual).map(([name, value]) => [name, typeof value === "function" && !PURE_EXPORTS.has(name) ? jest.fn() : value]));
};

export const toastMock = () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warn: jest.fn() } });
