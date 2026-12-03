"use client";

import type { Clip } from "@/config/site";
import { useBackgroundVideo } from "@/hooks/useBackgroundVideo";
import { PlayPause } from "./Icons";

/**
 * Decorative, muted, looping footage: a sharp poster first (2160p poster on large/HiDPI
 * screens), then the video when near the viewport. Always offers a pause control.
 */
export default function BgVideo({
  clip, eager = false, className = "", control = true, priority = false,
}: { clip: Clip; eager?: boolean; className?: string; control?: boolean; priority?: boolean }) {
  const { videoRef, playing, toggle, enabled } = useBackgroundVideo(clip, { eager });
  return (
    <div className={`bgv ${className}`} data-video-root>
      <picture className="bgv__poster" aria-hidden="true">
        {clip.posterPortrait && <source media="(max-aspect-ratio: 4/5)" srcSet={clip.posterPortrait} />}
        <img
          src={clip.poster}
          srcSet={clip.poster2160 ? `${clip.poster} 1920w, ${clip.poster2160} 3840w` : undefined}
          sizes="100vw"
          alt=""
          width={1920}
          height={1080}
          decoding="async"
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
        />
      </picture>
      {enabled && <video ref={videoRef} className="bgv__video" muted loop playsInline preload="none" aria-hidden="true" tabIndex={-1} />}
      {enabled && control && (
        <button type="button" className="bgv__toggle" onClick={toggle} aria-pressed={!playing}>
          <PlayPause playing={playing} />
          <span className="sr-only">{playing ? "Pause background video" : "Play background video"}</span>
        </button>
      )}
    </div>
  );
}
