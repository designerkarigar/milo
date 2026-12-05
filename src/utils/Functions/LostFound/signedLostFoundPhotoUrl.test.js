import { Auth, Storage } from "aws-amplify";
import { tryGetSignedPublicUrl } from "./signedLostFoundPhotoUrl";
import { parseAwsS3HttpUrlToObjectKey } from "../Others/resolveS3Url";

jest.mock("aws-amplify", () => ({ Auth: { currentCredentials: jest.fn(), federatedSignIn: jest.fn() }, Storage: { get: jest.fn() } }));
jest.mock("../Others/resolveS3Url", () => ({ parseAwsS3HttpUrlToObjectKey: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  Auth.currentCredentials.mockResolvedValue({ accessKeyId: "AK" });
  Storage.get.mockResolvedValue("https://signed");
});

it("ignores empty input and passes data URLs through", async () => {
  await expect(tryGetSignedPublicUrl("")).resolves.toBe("");
  await expect(tryGetSignedPublicUrl(42)).resolves.toBe("");
  await expect(tryGetSignedPublicUrl("data:image/png;base64,x")).resolves.toBe("data:image/png;base64,x");
  expect(Storage.get).not.toHaveBeenCalled();
});

it("signs a key with existing credentials", async () => {
  await expect(tryGetSignedPublicUrl(" lost/1.jpg ")).resolves.toBe("https://signed");
  expect(Storage.get).toHaveBeenCalledWith("lost/1.jpg", expect.objectContaining({ level: "public", customPrefix: { public: "" } }));
  expect(Auth.federatedSignIn).not.toHaveBeenCalled();
});

it("extracts the key from an S3 URL; unparseable URLs give ''", async () => {
  parseAwsS3HttpUrlToObjectKey.mockReturnValueOnce("k/1.jpg").mockReturnValueOnce(null);
  await tryGetSignedPublicUrl("https://bucket.s3.amazonaws.com/k/1.jpg");
  expect(Storage.get.mock.calls[0][0]).toBe("k/1.jpg");
  await expect(tryGetSignedPublicUrl("https://other.example/x")).resolves.toBe("");
});

it("federates with the stored id token when there are no credentials", async () => {
  Auth.currentCredentials.mockRejectedValue(new Error("none"));
  localStorage.setItem("idToken", "tok");
  localStorage.setItem("username", "asha");
  await tryGetSignedPublicUrl("k");
  expect(Auth.federatedSignIn).toHaveBeenCalledWith(expect.stringContaining("cognito-idp.ap-south-1.amazonaws.com/"), expect.objectContaining({ token: "tok" }), { name: "asha" });
});

it("still tries Storage without a token; failures and non-strings give ''", async () => {
  Auth.currentCredentials.mockResolvedValue({});
  localStorage.setItem("idToken", "0");
  await expect(tryGetSignedPublicUrl("k")).resolves.toBe("https://signed");
  expect(Auth.federatedSignIn).not.toHaveBeenCalled();
  Storage.get.mockResolvedValueOnce({ not: "a string" });
  await expect(tryGetSignedPublicUrl("k")).resolves.toBe("");
  Storage.get.mockRejectedValueOnce(new Error("403"));
  await expect(tryGetSignedPublicUrl("k")).resolves.toBe("");
});
