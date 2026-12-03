import { fetchReels, videoSourceOf } from "./zealsApi";
import { apiClient } from "../Api/apiClient";

jest.mock("../Api/apiClient", () => ({
  apiClient: { get: jest.fn() },
  apiErrorMessage: jest.fn(),
  assertOk: jest.fn(),
  responseBody: (response) => response?.data?.response ?? null,
  unwrapFirst: jest.fn(),
  unwrapList: (response) => response?.data?.response?.record || [],
}));
jest.mock("../Api/fetchEntireCollection", () => ({ fetchEntireCollection: jest.fn() }));

describe("videoSourceOf", () => {
  it("prefers the transcoded HLS master", () => {
    expect(videoSourceOf({ processedVideoFile: { url: "http://h/zeal/1/master.m3u8" }, files: [{ type: "VIDEO", url: "https://f/a.mp4" }] })).toEqual({ src: "http://h/zeal/1/master.m3u8", hls: true });
  });

  it("skips malformed processed URLs and falls back to an MP4 file, then the original upload", () => {
    const broken = { url: ".\\http:\\zeals.milo.social\\zeal\\x\\master.m3u8" };
    expect(videoSourceOf({ processedVideoFile: broken, files: [{ type: "VIDEO", url: "https://f/a.m3u8" }, { type: "VIDEO", url: "https://f/a.mp4" }] })).toEqual({ src: "https://f/a.mp4", hls: false });
    expect(videoSourceOf({ files: [{ type: "IMAGE", url: "https://f/a.jpg" }], videoFile: { url: "https://f/raw.mp4" } })).toEqual({ src: "https://f/raw.mp4", hls: false });
    expect(videoSourceOf({ files: [] })).toBeNull();
  });
});

describe("fetchReels", () => {
  it("asks for approved VIDEO zeals and treats 'No zeals found' as empty", async () => {
    apiClient.get.mockResolvedValueOnce({ data: { response: { status: "error", message: "No zeals found" } } });
    expect(await fetchReels(0)).toEqual({ items: [], hasMore: false });
    expect(apiClient.get).toHaveBeenCalledWith("/zeals/find", { params: { type: "VIDEO", pageNo: 0, pageSize: 10 } });
  });
});
