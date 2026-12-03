import { parseAwsS3HttpUrlToObjectKey, resolveS3Url, resolveS3UrlForDisplay } from "./resolveS3Url";
import { StaticMediaBaseUrl } from "../../Constants/Url";

const base = StaticMediaBaseUrl.endsWith("/") ? StaticMediaBaseUrl : `${StaticMediaBaseUrl}/`;

describe("resolveS3Url", () => {
  it("maps object keys to the media CDN, encoding each segment", () => {
    expect(resolveS3Url("user@x/pets/my dog.jpg")).toBe(`${base}user%40x/pets/my%20dog.jpg`);
    expect(resolveS3Url("/lead/slash.png")).toBe(`${base}lead/slash.png`);
  });

  it("rewrites raw (private) S3 URLs to the CDN — path-style and virtual-hosted", () => {
    expect(resolveS3Url("https://s3.ap-south-1.amazonaws.com/milo-s3-bucket-25/u1/lnf/a.jpg")).toBe(`${base}u1/lnf/a.jpg`);
    expect(resolveS3Url("https://milo-s3-bucket-25.s3.ap-south-1.amazonaws.com/u1/lnf/b.jpg")).toBe(`${base}u1/lnf/b.jpg`);
    expect(parseAwsS3HttpUrlToObjectKey("https://example.com/a.jpg")).toBe("");
  });

  it("leaves other URLs, data: and blob: alone; blanks → empty", () => {
    const fb = "https://firebasestorage.googleapis.com/v0/b/app/o/x.jpg?alt=media";
    expect(resolveS3Url(fb)).toBe(fb);
    expect(resolveS3Url("data:image/png;base64,AAA")).toBe("data:image/png;base64,AAA");
    expect(resolveS3Url("blob:http://localhost/1")).toBe("blob:http://localhost/1");
    expect(resolveS3Url("")).toBe("");
    expect(resolveS3Url("   ")).toBe("");
    expect(resolveS3Url(null)).toBe("");
  });

  it("the display alias behaves the same", () => {
    expect(resolveS3UrlForDisplay).toBe(resolveS3Url);
  });
});
