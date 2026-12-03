import { buildProfilePayload, buildProfilePhotoPayload, cleanLocation, updateMyProfile, updateMyProfilePhoto } from "./profileApi";
import { apiClient } from "../Api/apiClient";
import { errorResponse, httpError, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());

beforeEach(() => jest.clearAllMocks());

describe("cleanLocation", () => {
  it("keeps known text keys trimmed and stringified; drops blanks and unknown keys", () => {
    expect(cleanLocation({ address: " 1 MG Rd ", city: "Pune", state: "", zip: 411001, country: null, extra: "x" }))
      .toEqual({ address: "1 MG Rd", city: "Pune", zip: "411001" });
  });

  it("keeps coordinates only when both are real, in-range numbers", () => {
    expect(cleanLocation({ lat: "18.5", long: "73.8" })).toEqual({ lat: 18.5, long: 73.8 });
    expect(cleanLocation({ lat: 0, long: 0 })).toEqual({ lat: 0, long: 0 });
    expect(cleanLocation({ lat: "18.5" })).toEqual({});
    expect(cleanLocation({ lat: "", long: "73" })).toEqual({});
    expect(cleanLocation({ lat: "abc", long: "73" })).toEqual({});
    expect(cleanLocation({ lat: 91, long: 10 })).toEqual({});
    expect(cleanLocation({ lat: 10, long: -181 })).toEqual({});
  });

  it("returns undefined for non-objects", () => {
    expect(cleanLocation(null)).toBeUndefined();
    expect(cleanLocation("Pune")).toBeUndefined();
  });
});

describe("buildProfilePayload", () => {
  it("sends only editable fields, trimmed; never roles, ids or verification", () => {
    const payload = buildProfilePayload({
      firstName: " Asha ", lastName: "K", mobile: "+911234", about: " hi ", customRole: "admin", role: "admin",
      verified: true, uid: "u1", devices: [], location: { city: " Pune ", lat: "x" },
    });
    expect(payload).toEqual({ firstName: "Asha", lastName: "K", mobile: "+911234", about: "hi", location: { city: "Pune" } });
  });

  it("omits fields the form did not include and a non-object location", () => {
    expect(buildProfilePayload({ about: "x", location: "nowhere" })).toEqual({ about: "x" });
    expect(buildProfilePayload(undefined)).toEqual({});
  });
});

describe("buildProfilePhotoPayload", () => {
  it("puts the new profile image first and keeps the other photos as non-profile", () => {
    const current = [{ url: "a/1.png", isProfile: false, caption: "c" }, { url: "a/old.png", isProfile: true }, { caption: "no url" }, null];
    expect(buildProfilePhotoPayload(current, "BASE64", "image/png")).toEqual({
      photos: [
        { isProfile: true, image: "BASE64", contentType: "image/png" },
        { url: "a/1.png", isProfile: false, caption: "c" },
      ],
    });
    expect(buildProfilePhotoPayload(undefined, "B", "image/jpeg").photos).toHaveLength(1);
  });
});

describe("updateMyProfile / updateMyProfilePhoto", () => {
  it("PUTs /user with the cleaned payload and returns the updated record", async () => {
    apiClient.put.mockResolvedValue(okResponse([{ uid: "u1", firstName: "Asha" }]));
    await expect(updateMyProfile({ firstName: " Asha ", customRole: "admin" })).resolves.toEqual({ uid: "u1", firstName: "Asha" });
    expect(apiClient.put).toHaveBeenCalledWith("/user", { firstName: "Asha" });
  });

  it("turns an API-level error into a thrown error with the server's message", async () => {
    apiClient.put.mockResolvedValue(errorResponse("Mobile already in use"));
    await expect(updateMyProfile({ mobile: "1" })).rejects.toThrow("Mobile already in use");
  });

  it("uses a friendly fallback when the request fails without a message", async () => {
    apiClient.put.mockRejectedValue(httpError(500, {}, ""));
    await expect(updateMyProfile({})).rejects.toThrow("We couldn't save your profile.");
    apiClient.put.mockResolvedValue(errorResponse(""));
    await expect(updateMyProfilePhoto([], "B", "image/png")).rejects.toThrow("We couldn't update your photo.");
  });

  it("uploads the profile photo through PUT /user", async () => {
    apiClient.put.mockResolvedValue(okResponse({ uid: "u1", profilePhoto: "u1/profile.png" }));
    await expect(updateMyProfilePhoto([{ url: "x.png" }], "B", "image/png")).resolves.toEqual({ uid: "u1", profilePhoto: "u1/profile.png" });
    expect(apiClient.put.mock.calls[0][1].photos[0]).toEqual({ isProfile: true, image: "B", contentType: "image/png" });
  });
});
