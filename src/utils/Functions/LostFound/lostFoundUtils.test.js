import {
  fileToBase64Data,
  filterActiveLostReports,
  formatLostFoundLastSeenLine,
  formatRelativeShort,
  formatSightingClock,
  formatSightingDayHeading,
  formatSightingFullTimestamp,
  formatTimeSince,
  getFirstPhotoStorageKey,
  getLostFoundReunionApiUid,
  getLostFoundStableId,
  getNormalizedLostFoundStatus,
  getSightingsApiReportId,
  hasVisibleReporterContact,
  hasVisibleWitnessContact,
  haversineKm,
  isLostFoundReportOwner,
  isLostReportMarkedReunited,
  mongoPrimaryKeyString,
  normalizeLostFoundRecord,
  normalizeLostFoundRecords,
  normalizeSightingRecord,
  normalizeSightingRecords,
  pickLostFoundSightingCount,
  pickOwnerReportStatusLabel,
  pickPhotoUrl,
  pickReporterContactFields,
  pickReporterContactPrivacy,
  pickReunionStory,
  pickSightingWitnessLabel,
  pickVisibleReporterContact,
  pickVisibleWitnessContact,
  pickWitnessContactFields,
  pickWitnessContactPrivacy,
  pickWitnessDisplayName,
  sightingStableId,
} from "./lostFoundUtils";

jest.mock("../Others/resolveS3Url", () => ({
  resolveS3UrlForDisplay: (u) => `resolved:${u}`,
  parseAwsS3HttpUrlToObjectKey: (u) => (u.includes("amazonaws.com/") ? u.split("amazonaws.com/")[1] : null),
}));

const b64 = (obj) => btoa(JSON.stringify(obj));
const jwt = (claims) => `h.${b64(claims)}.s`;

beforeEach(() => localStorage.clear());

describe("reporter contact (privacy rules)", () => {
  it("collects contact and account from the many field spellings, nested reporter/user included", () => {
    expect(pickReporterContactFields({ contact_details: " 98765 43210 ", user_name: "asha" })).toEqual({ contactDetails: "98765 43210", userName: "asha" });
    expect(pickReporterContactFields({ reporter: { phone: "111" }, user: { email: "u@x.io" } })).toEqual({ contactDetails: "111", userName: "u@x.io" });
    expect(pickReporterContactFields(null)).toEqual({ contactDetails: "", userName: "" });
  });

  it("privacy flags default to allowed; explicit false/'false'/0 hide a channel; first source wins", () => {
    expect(pickReporterContactPrivacy({})).toEqual({ phoneContactAllowed: true, emailContactAllowed: true });
    expect(pickReporterContactPrivacy({ phone_contact_allowed: "false", shareEmail: 0 })).toEqual({ phoneContactAllowed: false, emailContactAllowed: false });
    expect(pickReporterContactPrivacy({ sharePhone: "yes", reporter: { phoneAllowed: false }, user: { emailAllowed: 1 } }))
      .toEqual({ phoneContactAllowed: false, emailContactAllowed: true });
    expect(pickReporterContactPrivacy(undefined)).toEqual({ phoneContactAllowed: true, emailContactAllowed: true });
  });

  it("shows a phone only when allowed; falls back to a phone-like account name", () => {
    expect(pickVisibleReporterContact({ contactDetails: "+91 98765 43210", userName: "asha@x.io" }))
      .toMatchObject({ phoneDisplay: "+91 98765 43210", emailDisplay: "asha@x.io" });
    expect(pickVisibleReporterContact({ contactDetails: "call me", userName: "9876543210" }).phoneDisplay).toBe("9876543210");
    expect(pickVisibleReporterContact({ contactDetails: "12345" }).phoneDisplay).toBe(""); // < 7 digits is not a phone
  });

  it("hides the hidden channel but keeps the allowed one", () => {
    const report = { contactDetails: "9876543210", userName: "asha@x.io", phoneContactAllowed: false };
    expect(pickVisibleReporterContact(report)).toMatchObject({ phoneDisplay: "", emailDisplay: "asha@x.io" });
    expect(pickVisibleReporterContact({ ...report, phoneContactAllowed: true, emailContactAllowed: false }))
      .toMatchObject({ phoneDisplay: "9876543210", emailDisplay: "" });
  });

  it("both flags off but contactDetails clearly holds a reach-out → shown on its matching channel only", () => {
    const off = { phoneContactAllowed: false, emailContactAllowed: false };
    expect(pickVisibleReporterContact({ ...off, contactDetails: "me@x.io", userName: "9876543210" }))
      .toMatchObject({ emailDisplay: "me@x.io", phoneDisplay: "" });
    expect(pickVisibleReporterContact({ ...off, contactDetails: "98765 43210" })).toMatchObject({ phoneDisplay: "98765 43210", emailDisplay: "" });
    expect(pickVisibleReporterContact({ ...off, contactDetails: "ask at shop" })).toMatchObject({ phoneDisplay: "", emailDisplay: "" });
    expect(hasVisibleReporterContact({ ...off, userName: "9876543210" })).toBe(false);
    expect(hasVisibleReporterContact({ contactDetails: "9876543210" })).toBe(true);
  });
});

describe("witness contact (opt-in privacy)", () => {
  it("collects witness contact fields and label", () => {
    expect(pickWitnessContactFields({ witness_contact: " w@x.io ", witnessName: "Ravi" })).toEqual({ contactDetails: "w@x.io", userName: "Ravi" });
    expect(pickWitnessContactFields(null)).toEqual({ contactDetails: "", userName: "" });
    expect(pickSightingWitnessLabel({ user_name: "r" })).toBe("r");
    expect(pickSightingWitnessLabel(null)).toBe("");
  });

  it("nothing is shared unless a flag says true; a blanket flag shares both", () => {
    expect(pickWitnessContactPrivacy({})).toEqual({ phoneContactAllowed: false, emailContactAllowed: false });
    expect(pickWitnessContactPrivacy(null)).toEqual({ phoneContactAllowed: false, emailContactAllowed: false });
    expect(pickWitnessContactPrivacy({ share_phone: "true" })).toEqual({ phoneContactAllowed: true, emailContactAllowed: false });
    expect(pickWitnessContactPrivacy({ shareContact: true, sharePhone: false })).toEqual({ phoneContactAllowed: true, emailContactAllowed: true });
  });

  it("only opted-in channels are visible", () => {
    const s = { contactDetails: "9876543210", userName: "ravi@x.io" };
    expect(pickVisibleWitnessContact(s)).toMatchObject({ phoneDisplay: "", emailDisplay: "" });
    expect(hasVisibleWitnessContact(s)).toBe(false);
    expect(pickVisibleWitnessContact({ ...s, sharePhone: true })).toMatchObject({ phoneDisplay: "9876543210", emailDisplay: "" });
    expect(pickVisibleWitnessContact({ ...s, shareEmail: true })).toMatchObject({ phoneDisplay: "", emailDisplay: "ravi@x.io" });
    expect(pickVisibleWitnessContact({ userName: "9876543210", sharePhone: true }).phoneDisplay).toBe("9876543210");
    expect(hasVisibleWitnessContact({ ...s, shareContact: true })).toBe(true);
  });

  it("never shows a private email or phone as the witness's name", () => {
    expect(pickWitnessDisplayName({ userName: "ravi@x.io" })).toBe("Community helper");
    expect(pickWitnessDisplayName({ userName: "9876543210" })).toBe("Community helper");
    expect(pickWitnessDisplayName({ userName: "ravi@x.io", shareEmail: true })).toBe("ravi@x.io");
    expect(pickWitnessDisplayName({ userName: "9876543210", sharePhone: true })).toBe("9876543210");
    expect(pickWitnessDisplayName({ userName: "Ravi" })).toBe("Ravi");
    expect(pickWitnessDisplayName({})).toBe("");
  });
});

describe("isLostFoundReportOwner", () => {
  it("trusts an explicit server flag", () => {
    expect(isLostFoundReportOwner({ isMine: "true" }, null)).toBe(true);
  });

  it("matches the report's owner ids against the Firebase user, case-insensitively", () => {
    expect(isLostFoundReportOwner({ userName: "Asha@X.io" }, { email: "asha@x.io" })).toBe(true);
    expect(isLostFoundReportOwner({ firebaseUid: "uid-1" }, { uid: "UID-1" })).toBe(true);
    expect(isLostFoundReportOwner({ userName: "bob@x.io" }, { email: "asha@x.io" })).toBe(false);
  });

  it("matches stored usernames and Cognito token claims", () => {
    localStorage.setItem("userName", "asha");
    expect(isLostFoundReportOwner({ userName: "ASHA" }, null)).toBe(true);
    localStorage.clear();
    localStorage.setItem("idToken", jwt({ "cognito:username": "admin1", sub: "s-1" }));
    expect(isLostFoundReportOwner({ cognitoUsername: "admin1" }, null)).toBe(true);
    expect(isLostFoundReportOwner({ reporter: { sub: "s-1" } }, null)).toBe(true);
  });

  it("an email in contactDetails counts as an owner id; a phone does not", () => {
    expect(isLostFoundReportOwner({ contactDetails: "asha@x.io" }, { email: "asha@x.io" })).toBe(true);
    expect(isLostFoundReportOwner({ contactDetails: "9876543210" }, { phoneNumber: "9876543210" })).toBe(false);
  });

  it("false when either side has no ids, for junk tokens and non-objects", () => {
    expect(isLostFoundReportOwner(null, { email: "a" })).toBe(false);
    expect(isLostFoundReportOwner({}, { email: "a" })).toBe(false);
    expect(isLostFoundReportOwner({ userName: "a" }, null)).toBe(false);
    localStorage.setItem("idToken", "0");
    expect(isLostFoundReportOwner({ userName: "a" }, null)).toBe(false);
    localStorage.setItem("idToken", "nodots");
    expect(isLostFoundReportOwner({ userName: "a" }, null)).toBe(false);
    localStorage.setItem("idToken", "h.%%%.s");
    expect(isLostFoundReportOwner({ userName: "a" }, null)).toBe(false);
  });
});

describe("sightings", () => {
  it("normalises time (ISO, seconds or ms), notes, photo, help flag and location", () => {
    const s = normalizeSightingRecord({
      seen_at: "2026-12-01T10:00:00Z", note: " near gate ", confidenceLevel: "high", image: "p.jpg", can_help: "false",
      location: { latitude: "18.5", lng: 73.8, formattedAddress: "MG Road" },
    });
    expect(s).toMatchObject({
      seenAt: "2026-12-01T10:00:00.000Z", notes: "near gate", confidence: "high", photoUrl: "p.jpg", canHelp: false,
      location: { address: "MG Road", lat: 18.5, long: 73.8 },
    });
    expect(normalizeSightingRecord({ time: 1764583200 }).seenAt).toBe(new Date(1764583200 * 1000).toISOString());
    expect(normalizeSightingRecord({ time: 1764583200000 }).seenAt).toBe(new Date(1764583200000).toISOString());
    expect(normalizeSightingRecord({ seenAt: "not a date" }).seenAt).toBe("not a date");
    expect(normalizeSightingRecord({ time: "x" }).seenAt).toBe("");
    expect(normalizeSightingRecord({ landmark: "Temple" })).toMatchObject({ canHelp: true, location: { address: "Temple" } });
    expect(normalizeSightingRecord(null)).toBeNull();
  });

  it("normalises lists and drops junk rows", () => {
    expect(normalizeSightingRecords([{ notes: "a" }, null, 5])).toHaveLength(1);
    expect(normalizeSightingRecords("x")).toEqual([]);
  });

  it("stable ids from uid / id / $oid, else an index-based key", () => {
    expect(sightingStableId({ uid: "s1" }, 0)).toBe("s1");
    expect(sightingStableId({ _id: { $oid: "abc" } }, 0)).toBe("abc");
    expect(sightingStableId({ seenAt: "t" }, 2)).toBe("s-2-t");
    expect(sightingStableId(null, 3)).toBe("s-3");
  });

  it("formats clock, day, full timestamp; invalid dates give placeholders", () => {
    expect(formatSightingClock("bad")).toBe("—");
    expect(formatSightingDayHeading("bad")).toBe("");
    expect(formatSightingFullTimestamp("bad")).toBe("—");
    expect(formatSightingClock("2026-12-01T10:05:00Z")).toMatch(/\d/);
    expect(formatSightingDayHeading("2026-12-01T10:05:00Z")).toMatch(/2026/);
    expect(formatSightingFullTimestamp("2026-12-01T10:05:00Z")).toMatch(/2026/);
  });

  it("relative labels: just now, mins, hrs, days, then a date", () => {
    const ago = (ms) => new Date(Date.now() - ms).toISOString();
    expect(formatRelativeShort(ago(10 * 1000))).toBe("just now");
    expect(formatRelativeShort(ago(60 * 1000))).toBe("1 min ago");
    expect(formatRelativeShort(ago(5 * 60 * 1000))).toBe("5 mins ago");
    expect(formatRelativeShort(ago(60 * 60 * 1000))).toBe("1 hr ago");
    expect(formatRelativeShort(ago(3 * 60 * 60 * 1000))).toBe("3 hrs ago");
    expect(formatRelativeShort(ago(24 * 60 * 60 * 1000))).toBe("1 day ago");
    expect(formatRelativeShort(ago(20 * 24 * 60 * 60 * 1000))).toMatch(/\d{4}/);
    expect(formatRelativeShort("bad")).toBe("");
  });
});

describe("status", () => {
  it("normalises status spellings and resolution to LOST / FOUND / REUNITED", () => {
    expect(getNormalizedLostFoundStatus({ status: "missing" })).toBe("LOST");
    expect(getNormalizedLostFoundStatus({ report_status: "found_pet" })).toBe("FOUND");
    expect(getNormalizedLostFoundStatus({ status: "reunited_pet" })).toBe("REUNITED");
    expect(getNormalizedLostFoundStatus({ status: "LOST", resolutionStatus: "resolved" })).toBe("REUNITED");
    expect(getNormalizedLostFoundStatus({ resolution_status: "CLOSED" })).toBe("REUNITED");
    expect(getNormalizedLostFoundStatus({ status: "FOUND", resolutionStatus: "CLOSED" })).toBe("FOUND");
    expect(getNormalizedLostFoundStatus({ status: "draft" })).toBe("DRAFT");
    expect(getNormalizedLostFoundStatus({})).toBe("");
    expect(getNormalizedLostFoundStatus(null)).toBe("");
  });

  it("reunited / active helpers", () => {
    expect(isLostReportMarkedReunited({ status: "REUNITED" })).toBe(true);
    expect(filterActiveLostReports([{ status: "LOST" }, { status: "FOUND" }, { status: "LOST", resolutionStatus: "CLOSED" }])).toEqual([{ status: "LOST" }]);
    expect(filterActiveLostReports(null)).toEqual([]);
    expect(pickOwnerReportStatusLabel({ status: "REUNITED" })).toBe("Reunited");
    expect(pickOwnerReportStatusLabel({ status: "FOUND", reportResolution: "resolved" })).toBe("Reunited");
    expect(pickOwnerReportStatusLabel({ status: "LOST" })).toBe("Active");
  });

  it("reunion story and sighting counts", () => {
    expect(pickReunionStory({ reunion_note: "Home!", reunionImageUrl: "r.jpg" })).toEqual({ message: "Home!", photoUrl: "r.jpg" });
    expect(pickReunionStory(null)).toEqual({ message: "", photoUrl: "" });
    expect(pickLostFoundSightingCount({ sightings_count: "3.7" })).toBe(3);
    expect(pickLostFoundSightingCount({ sightings: [1, 2] })).toBe(2);
    expect(pickLostFoundSightingCount({ sightingCount: -1 })).toBeNull();
    expect(pickLostFoundSightingCount({})).toBeNull();
    expect(pickLostFoundSightingCount(null)).toBeNull();
  });
});

describe("ids", () => {
  it("stable id prefers uid, then _id ($oid or plain), then id", () => {
    expect(getLostFoundStableId({ uid: " u1 ", _id: "m" })).toBe("u1");
    expect(getLostFoundStableId({ _id: { $oid: "o1" } })).toBe("o1");
    expect(getLostFoundStableId({ _id: 42 })).toBe("42");
    expect(getLostFoundStableId({ id: "i1" })).toBe("i1");
    expect(getLostFoundStableId(null)).toBe("");
    expect(mongoPrimaryKeyString({})).toBe("");
    expect(mongoPrimaryKeyString(null)).toBe("");
  });

  it("sightings report id prefers explicit report ids", () => {
    expect(getSightingsApiReportId({ lnf_report_id: "r1", uid: "u" })).toBe("r1");
    expect(getSightingsApiReportId({ uid: "u" })).toBe("u");
    expect(getSightingsApiReportId(null)).toBe("");
  });

  it("reunion uid: record uid, else the decoded route param, else other ids", () => {
    expect(getLostFoundReunionApiUid({ uid: "u1" }, "route")).toBe("u1");
    expect(getLostFoundReunionApiUid({}, "a%20b")).toBe("a b");
    expect(getLostFoundReunionApiUid({}, "%E0%A4%A")).toBe("%E0%A4%A"); // malformed escape kept as-is
    expect(getLostFoundReunionApiUid({ _id: "m1" }, "")).toBe("m1");
    expect(getLostFoundReunionApiUid(null, "")).toBe("");
  });
});

describe("records", () => {
  it("merges _loc into location, fills uid from _id and normalises status", () => {
    const r = normalizeLostFoundRecord({
      _id: "m1", status: "missing", location: { city: "", lat: "" }, _loc: { city: "Pune", zip: "411001", latitude: "18.5", lng: "73.8" },
    });
    expect(r).toMatchObject({ uid: "m1", status: "LOST", location: { city: "Pune", zip: "411001", lat: 18.5, long: 73.8 } });
    expect(normalizeLostFoundRecord({ location: {} }).uid).toBeUndefined();
    expect(normalizeLostFoundRecord("x")).toBe("x");
    expect(normalizeLostFoundRecords([{ uid: "a" }])).toHaveLength(1);
    expect(normalizeLostFoundRecords(null)).toEqual([]);
  });

  it("last-seen line: address, else city/state/country, else a dash", () => {
    expect(formatLostFoundLastSeenLine({ location: { address: " 1 MG Rd " } })).toBe("1 MG Rd");
    expect(formatLostFoundLastSeenLine({ location: { city: "Pune", country: "India" } })).toBe("Pune, India");
    expect(formatLostFoundLastSeenLine({})).toBe("—");
  });

  it("time since and distance", () => {
    expect(formatTimeSince(Date.now() - 30 * 1000)).toBe("just now");
    expect(formatTimeSince(Date.now() - 5 * 60000)).toBe("5m ago");
    expect(formatTimeSince(Date.now() - 3 * 3600000)).toBe("3h ago");
    expect(formatTimeSince(Date.now() - 2 * 86400000)).toBe("2d ago");
    expect(formatTimeSince(0)).toBe("—");
    expect(formatTimeSince("x")).toBe("—");
    expect(haversineKm({ lat: 18.52, long: 73.85 }, { lat: 18.52, long: 73.85 })).toBe(0);
    expect(haversineKm({ lat: 28.6139, long: 77.209 }, { lat: 19.076, long: 72.8777 })).toBeCloseTo(1153, -1);
    expect(haversineKm(null, { lat: 1, long: 1 })).toBeNull();
    expect(haversineKm({ lat: "x", long: 1 }, { lat: 1, long: 1 })).toBeNull();
  });
});

describe("photos", () => {
  it("storage key from the first photo; S3 https URLs reduced to their object key", () => {
    expect(getFirstPhotoStorageKey({ photos: ["a/b.jpg"] })).toBe("a/b.jpg");
    expect(getFirstPhotoStorageKey({ photos: [{ path: "p.jpg" }] })).toBe("p.jpg");
    expect(getFirstPhotoStorageKey({ photos: [{ url: "https://b.s3.amazonaws.com/k/1.jpg" }] })).toBe("k/1.jpg");
    expect(getFirstPhotoStorageKey({ photos: [{ url: "https://cdn.test/x.jpg" }] })).toBe("");
    expect(getFirstPhotoStorageKey({ photos: [{}] })).toBe("");
    expect(getFirstPhotoStorageKey({})).toBe("");
  });

  it("display URL: profile photo, top-level url, first photo, base64 (incl. raw SVG) or empty", () => {
    expect(pickPhotoUrl({ profilePhoto: "pp.jpg" })).toBe("resolved:pp.jpg");
    expect(pickPhotoUrl({ image_url: "i.jpg" })).toBe("resolved:i.jpg");
    expect(pickPhotoUrl({ photos: ["s.jpg"] })).toBe("resolved:s.jpg");
    expect(pickPhotoUrl({ photos: [{ cdnUrl: "c.jpg" }] })).toBe("resolved:c.jpg");
    expect(pickPhotoUrl({ photos: [{ base64Data: "AAA", contentType: "image/png" }] })).toBe("data:image/png;base64,AAA");
    expect(pickPhotoUrl({ photos: [{ base64Data: "<svg/>" }] })).toBe(`data:image/jpeg;utf8,${encodeURIComponent("<svg/>")}`);
    expect(pickPhotoUrl({ photos: [{}] })).toBe("");
    expect(pickPhotoUrl({})).toBe("");
    expect(pickPhotoUrl(null)).toBe("");
  });

  it("fileToBase64Data strips the data-URL header; no file → empty", async () => {
    const file = new File(["hi"], "a.txt", { type: "text/plain" });
    await expect(fileToBase64Data(file)).resolves.toBe(btoa("hi"));
    await expect(fileToBase64Data(null)).resolves.toBe("");
  });
});
