import React, { useEffect, useRef, useState } from "react";

/**
 * <video> that also plays HLS (.m3u8). Safari/iOS play HLS natively; elsewhere hls.js (loaded on demand, so pages
 * without reels don't pay for it) feeds the stream through Media Source Extensions. Plain MP4 sources play natively.
 * Shows `fallback` text when the stream can't be played (dead link, unsupported browser).
 */
export const HlsVideo = ({ src, hls = false, poster, className, fallback = "This video can't be played right now.", ...videoProps }) => {
  const videoRef = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    setFailed(false);
    if (!video || !src) return undefined;

    if (!hls || video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = src;
      return () => {
        video.removeAttribute("src");
        video.load();
      };
    }

    let player = null;
    let cancelled = false;
    // Starting the load aborts the play() that triggered it (the browser rejects it with AbortError and the video
    // stays paused), so resume once the first data can play.
    const resumeWhenReady = () => {
      if (video.paused) video.play().catch(() => {});
    };
    const startOnPlay = () => {
      if (!player) return;
      video.addEventListener("canplay", resumeWhenReady, { once: true });
      player.startLoad();
    };
    import("hls.js")
      .then(({ default: Hls }) => {
        if (cancelled) return;
        if (!Hls.isSupported()) {
          setFailed(true);
          return;
        }
        // Fetch only the playlist up front; segments start loading on the first play (a feed has many players).
        player = new Hls({ capLevelToPlayerSize: true, autoStartLoad: false });
        video.addEventListener("play", startOnPlay, { once: true });
        player.on(Hls.Events.ERROR, (_event, data) => {
          if (data?.fatal) {
            player.destroy();
            player = null;
            setFailed(true);
          }
        });
        player.loadSource(src);
        player.attachMedia(video);
      })
      .catch(() => !cancelled && setFailed(true));

    return () => {
      cancelled = true;
      video.removeEventListener("play", startOnPlay);
      video.removeEventListener("canplay", resumeWhenReady);
      if (player) player.destroy();
    };
  }, [src, hls]);

  if (!src || failed) {
    return (
      <div className={className} role="note" style={{ display: "flex", alignItems: "center", justifyContent: "center", background: "#0f172a", color: "#cbd5e1", minHeight: 180, padding: 16, textAlign: "center" }}>
        {fallback}
      </div>
    );
  }
  // eslint-disable-next-line jsx-a11y/media-has-caption -- user reels carry no caption tracks
  return <video ref={videoRef} className={className} poster={poster} controls playsInline preload="metadata" onError={() => setFailed(true)} {...videoProps} />;
};

export default HlsVideo;
