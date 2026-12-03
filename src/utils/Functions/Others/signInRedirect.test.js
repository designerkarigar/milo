import { describeNextPath, safeNextPath, signInUrl } from "./signInRedirect";

describe("sign-in redirect", () => {
  it("only follows same-site paths after sign-in", () => {
    expect(safeNextPath("/lost-found/abc?x=1")).toBe("/lost-found/abc?x=1");
    expect(safeNextPath("//evil.example/x")).toBeNull();
    expect(safeNextPath("/\\evil.example")).toBeNull();
    expect(safeNextPath("https://evil.example")).toBeNull();
    expect(safeNextPath("")).toBeNull();
    expect(safeNextPath(null)).toBeNull();
  });

  it("builds the sign-in URL with an encoded return path", () => {
    expect(signInUrl("/lost-found/abc?tab=x")).toBe("/home?signin=1&next=%2Flost-found%2Fabc%3Ftab%3Dx");
    expect(signInUrl("https://evil.example")).toBe("/home?signin=1");
  });

  it("names the destination for the login notice", () => {
    expect(describeNextPath("/lost-found/abc")).toBe("this Lost & Found report");
    expect(describeNextPath("/lost-found/abc/sighting")).toBe("report a sighting");
    expect(describeNextPath("/my-pets")).toBe("your pets");
    expect(describeNextPath("/unknown")).toBe("this page");
  });
});
