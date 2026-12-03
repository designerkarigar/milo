import { uploadImage } from "./uploadImage";
import { Auth, Storage } from "aws-amplify";

jest.mock("aws-amplify", () => ({
  Auth: { currentCredentials: jest.fn(), federatedSignIn: jest.fn() },
  Storage: { put: jest.fn() },
}));
jest.mock("./resolveS3Url", () => ({ resolveS3Url: (key) => `https://cdn.test/${key}` }));

const PNG = "data:image/png;base64,iVBORw0KGgo=";
const jwt = (claims) => `h.${btoa(JSON.stringify(claims))}.s`;

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  localStorage.setItem("idToken", jwt({ sub: "sub-1" }));
  Auth.currentCredentials.mockResolvedValue({ accessKeyId: "AKIA" });
  Storage.put.mockResolvedValue({ key: "k" });
});

describe("uploadImage", () => {
  it("uploads a data URL under the user's folder and returns the public URL", async () => {
    localStorage.setItem("username", "asha");
    const url = await uploadImage(PNG);
    expect(url).toMatch(/^https:\/\/cdn\.test\/asha\/images\/\d+-\d+\.png$/);
    const [key, blob, options] = Storage.put.mock.calls[0];
    expect(key).toMatch(/^asha\/images\/.+\.png$/);
    expect(blob.type).toBe("image/png");
    expect(options).toMatchObject({ contentType: "image/png", level: "public", bucket: "milo-s3-bucket-25", region: "ap-south-1" });
    expect(Auth.federatedSignIn).not.toHaveBeenCalled();
  });

  it("falls back to the token's sub for the folder; unknown mime types get .jpg", async () => {
    await uploadImage("data:image/avif;base64,AAAA");
    expect(Storage.put.mock.calls[0][0]).toMatch(/^sub-1\/images\/.+\.jpg$/);
  });

  it("accepts non-base64 (URL-encoded SVG) data URLs", async () => {
    await uploadImage(`data:image/svg+xml,${encodeURIComponent("<svg></svg>")}`);
    expect(Storage.put.mock.calls[0][2].contentType).toBe("image/svg+xml");
  });

  it("gets AWS credentials through the Cognito id token when there are none", async () => {
    Auth.currentCredentials.mockResolvedValueOnce(null).mockResolvedValueOnce({ accessKeyId: "AKIA" });
    await uploadImage(PNG);
    expect(Auth.federatedSignIn).toHaveBeenCalledWith(
      "cognito-idp.ap-south-1.amazonaws.com/ap-south-1_HSc9Q5dtl",
      expect.objectContaining({ token: localStorage.getItem("idToken") }),
      { name: "user" }
    );
  });

  it("refuses without a session, or when credentials can't be obtained", async () => {
    localStorage.setItem("idToken", "0");
    await expect(uploadImage(PNG)).rejects.toThrow("Missing idToken for S3 upload");
    localStorage.setItem("idToken", jwt({ sub: "s" }));
    Auth.currentCredentials.mockRejectedValueOnce(new Error("no")).mockResolvedValueOnce({});
    await expect(uploadImage(PNG)).rejects.toThrow("Unable to obtain AWS credentials for direct S3 upload");
    expect(Storage.put).not.toHaveBeenCalled();
  });

  it("rejects data it can't read and reports storage errors", async () => {
    await expect(uploadImage("https://x/y.png")).rejects.toThrow("Could not read image data for upload");
    await expect(uploadImage("data:image/png;base64")).rejects.toThrow("Could not read image data for upload");
    Storage.put.mockRejectedValue({ response: { data: { error: "AccessDenied" } } });
    await expect(uploadImage(PNG)).rejects.toThrow("AccessDenied");
  });

  it("reads blob: URLs (from the editor) before uploading", async () => {
    const original = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({ blob: () => Promise.resolve(new Blob(["x"], { type: "image/png" })) });
    try {
      await uploadImage("blob:http://localhost/abc");
      expect(global.fetch).toHaveBeenCalledWith("blob:http://localhost/abc");
      expect(Storage.put.mock.calls[0][2].contentType).toBe("image/png");
    } finally {
      global.fetch = original;
    }
  });
});
