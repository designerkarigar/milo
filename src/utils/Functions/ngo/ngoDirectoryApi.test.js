import { fetchNgos, normalizeNgo, toSafeUrl } from "./ngoDirectoryApi";
import { apiClient } from "../Api/apiClient";
import { okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());

beforeEach(() => jest.clearAllMocks());

it("normalises an NGO record", () => {
  expect(
    normalizeNgo({
      uid: "n1", organizationName: " Paws Trust ", contactPersonName: "Asha", mobile: "99", website: "paws.org", aboutUs: "a",
      historybackground: "h", initiatives: ["Rescue", ""], services: "Shelter", typeOfAnimalRescued: ["Dogs"], daysOfOperation: ["Mon"],
      availableHours: ["9-5"], adoptionProcess: "Visit", emergencyHelplineAvailable: "Yes", donationSupport: true, acceptedPayment: ["UPI"],
      location: { city: "Pune" }, photos: [{ url: "id", isIdProof: true }, { url: "p.jpg" }], verified: true,
    })
  ).toEqual({
    uid: "n1", name: "Paws Trust", contactPerson: "Asha", phone: "99", email: "", website: "paws.org", about: "a", history: "h",
    initiatives: ["Rescue"], services: ["Shelter"], animals: ["Dogs"], days: ["Mon"], hours: ["9-5"], adoptionProcess: "Visit",
    emergencyHelpline: true, acceptsDonations: true, payments: ["UPI"], location: { city: "Pune" }, city: "Pune", photo: "p.jpg", verified: true,
  });
});

it("defaults, and records without uid or name are dropped", () => {
  expect(normalizeNgo({ uid: "n", name: "N", emergencyHelplineAvailable: "no", services: " " })).toMatchObject({
    emergencyHelpline: false, acceptsDonations: false, services: [], hours: [], city: "", photo: "", verified: false,
  });
  expect(normalizeNgo({ uid: "n", profilePhoto: "x" })).toBeNull();
  expect(normalizeNgo({ name: "N" })).toBeNull();
  expect(normalizeNgo(null)).toBeNull();
});

it("public directory skips auth", async () => {
  apiClient.get.mockResolvedValue(okResponse([{ uid: "n1", name: "A" }, { uid: "n2" }]));
  await expect(fetchNgos()).resolves.toHaveLength(1);
  expect(apiClient.get).toHaveBeenCalledWith("/web/ngo", { params: { pageSize: 200 }, skipAuth: true });
});

it("safe URLs only", () => {
  expect(toSafeUrl("www.milo.social")).toBe("https://www.milo.social/");
  expect(toSafeUrl("HTTP://x.org/a")).toBe("http://x.org/a");
  expect(toSafeUrl(["javascript", "alert(1)"].join(":"))).toBe(""); // built so the linter doesn't treat it as a script URL
  expect(toSafeUrl("http://")).toBe("");
  expect(toSafeUrl(" ")).toBe("");
});
