import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { HlsVideo } from "./HlsVideo";

// A stand-in for hls.js: records calls so the test can drive the player lifecycle.
const instances = [];
jest.mock("hls.js", () => {
  class FakeHls {
    static isSupported() {
      return true;
    }
    constructor(config) {
      this.config = config;
      this.startLoad = jest.fn();
      this.loadSource = jest.fn();
      this.attachMedia = jest.fn();
      this.destroy = jest.fn();
      this.on = jest.fn();
      instances.push(this);
    }
  }
  FakeHls.Events = { ERROR: "hlsError" };
  return { __esModule: true, default: FakeHls };
});

describe("HlsVideo (hls.js path: browsers without native HLS)", () => {
  let playSpy;

  beforeEach(() => {
    instances.length = 0;
    jest.spyOn(HTMLMediaElement.prototype, "canPlayType").mockReturnValue("");
    jest.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
    playSpy = jest.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => Promise.resolve());
  });

  afterEach(() => jest.restoreAllMocks());

  it("loads only the playlist up front, starts loading on play, and resumes once the video can play", async () => {
    render(<HlsVideo src="http://host/zeal/1/master.m3u8" hls data-testid="player" />);
    await waitFor(() => expect(instances).toHaveLength(1));
    const player = instances[0];
    const video = screen.getByTestId("player");

    expect(player.config.autoStartLoad).toBe(false);
    expect(player.loadSource).toHaveBeenCalledWith("http://host/zeal/1/master.m3u8");
    expect(player.attachMedia).toHaveBeenCalledWith(video);
    expect(player.startLoad).not.toHaveBeenCalled();

    // The user presses play: segments start loading…
    video.dispatchEvent(new Event("play"));
    expect(player.startLoad).toHaveBeenCalledTimes(1);

    // …which aborts that play() in real browsers, so the component resumes once data can play.
    Object.defineProperty(video, "paused", { configurable: true, get: () => true });
    video.dispatchEvent(new Event("canplay"));
    expect(playSpy).toHaveBeenCalledTimes(1);

    // Only once: later canplay events (seeking etc.) don't force playback.
    video.dispatchEvent(new Event("canplay"));
    expect(playSpy).toHaveBeenCalledTimes(1);
  });

  it("doesn't call play() again when playback already continued", async () => {
    render(<HlsVideo src="http://host/zeal/2/master.m3u8" hls data-testid="player" />);
    await waitFor(() => expect(instances).toHaveLength(1));
    const video = screen.getByTestId("player");
    video.dispatchEvent(new Event("play"));
    Object.defineProperty(video, "paused", { configurable: true, get: () => false });
    video.dispatchEvent(new Event("canplay"));
    expect(playSpy).not.toHaveBeenCalled();
  });

  it("destroys the player on unmount", async () => {
    const { unmount } = render(<HlsVideo src="http://host/zeal/3/master.m3u8" hls />);
    await waitFor(() => expect(instances).toHaveLength(1));
    unmount();
    expect(instances[0].destroy).toHaveBeenCalled();
  });
});
