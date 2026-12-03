"use client";

import { useBackgroundVideo } from "@/hooks/useBackgroundVideo";
import { PlayPause } from "@/components/ui/Icons";

type Clip = {
  landscape: { av1?: string; webm?: string; mp4: string };
  portrait: { webm?: string; mp4: string };
  poster: string;
  posterPortrait: string;
};

/**
 * Decorative looping footage behind a section: poster first, video only when near the
 * viewport (never for reduced motion / Save-Data), always with a visible pause control.
 */
export default function SectionVideo({ clip, tone = "default" }: { clip: Clip; tone?: "default" | "deep" }) {
  const { videoRef, playing, toggle, enabled } = useBackgroundVideo(clip);
  return (
    <>
      <div className={`section-video section-video--${tone}`} aria-hidden="true">
        <img src={clip.poster} alt="" loading="lazy" decoding="async" width={1280} height={720} />
        {enabled && <video ref={videoRef} muted loop playsInline preload="none" tabIndex={-1} />}
        <div className="section-video__shade" />
      </div>
      {enabled && (
        <button className="media-toggle section-video__toggle" onClick={toggle} aria-pressed={!playing}>
          <PlayPause playing={playing} />
          <span className="visually-hidden">{playing ? "Pause background video" : "Play background video"}</span>
        </button>
      )}
    </>
  );
}
