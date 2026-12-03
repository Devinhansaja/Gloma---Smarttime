"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Clip, Rendition } from "@/config/site";

const AV1 = 'video/webm; codecs="av01.0.08M.10"';

/** Smallest rendition that still covers the screen sharply; AV1 when the browser can decode it. */
function pick(v: HTMLVideoElement, clip: Clip): string {
  const portrait = window.innerWidth / window.innerHeight < 0.8 && clip.portrait;
  const list: Rendition[] = portrait ? clip.portrait! : clip.landscape;
  const av1 = v.canPlayType(AV1) === "probably";
  const usable = list.filter((r) => r.type === "mp4" || av1);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  // landscape heights are 16:9, so the needed height follows from the CSS width × DPR
  const need = portrait ? window.innerHeight * dpr : (window.innerWidth * dpr * 9) / 16;
  const byHeight = [...usable].sort((a, b) => a.h - b.h || (a.type === "av1" ? -1 : 1));
  const fit = byHeight.find((r) => r.h >= need * 0.92) ?? byHeight[byHeight.length - 1];
  // prefer AV1 at the chosen height when both exist
  return (av1 && usable.find((r) => r.h === fit.h && r.type === "av1")?.src) || fit.src;
}

/**
 * Background video policy
 *  - never loads for prefers-reduced-motion or Save-Data (poster only)
 *  - resolution follows the screen: 2160p only on 4K-class displays
 *  - non-eager clips load when near the viewport; all pause off-screen
 *  - every clip waits for page load; on phones until the first touch/scroll (hero: or 6 s)
 */
export function useBackgroundVideo(clip: Clip, { eager = false } = {}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [playing, setPlaying] = useState(false);
  const userPaused = useRef(false);
  const inView = useRef(false);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!reduce && !saveData) setEnabled(true);
  }, []);

  useEffect(() => {
    const v = videoRef.current;
    if (!enabled || !v) return;
    let loaded = false;
    const load = () => { if (loaded) return; loaded = true; v.src = pick(v, clip); v.load(); };
    const onPlaying = () => { setPlaying(true); v.dataset.playing = "true"; };
    const onPause = () => setPlaying(false);
    v.addEventListener("playing", onPlaying);
    v.addEventListener("pause", onPause);
    const tryPlay = () => { if (inView.current && !userPaused.current) v.play().catch(() => {}); };

    const io = new IntersectionObserver(
      ([e]) => {
        inView.current = e.isIntersecting;
        if (e.isIntersecting) { load(); tryPlay(); } else if (!v.paused) v.pause();
      },
      { rootMargin: eager ? "0px" : "50% 0px" },
    );
    const target = v.closest("[data-video-root]") ?? v.parentElement ?? v;
    let started = false;
    const begin = () => { if (started) return; started = true; io.observe(target); };

    const kick = ["pointerdown", "touchstart", "scroll", "keydown"] as const;
    let timer = 0;
    const onKick = () => { kick.forEach((k) => window.removeEventListener(k, onKick)); window.clearTimeout(timer); begin(); };
    // phones: no clip decodes before the visitor touches or scrolls (the hero also starts after 6 s)
    const light = window.matchMedia("(pointer: coarse), (max-width: 767px)").matches;
    const after = () => {
      if (!light) { window.setTimeout(begin, eager ? 120 : 0); return; }
      kick.forEach((k) => window.addEventListener(k, onKick, { passive: true, once: true }));
      if (eager) timer = window.setTimeout(onKick, 6000);
    };
    if (document.readyState === "complete") after();
    else window.addEventListener("load", after, { once: true });

    return () => {
      kick.forEach((k) => window.removeEventListener(k, onKick));
      window.removeEventListener("load", after);
      window.clearTimeout(timer);
      io.disconnect();
      v.removeEventListener("playing", onPlaying);
      v.removeEventListener("pause", onPause);
    };
  }, [enabled, eager, clip]);

  const toggle = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) { userPaused.current = false; v.play().catch(() => {}); }
    else { userPaused.current = true; v.pause(); }
  }, []);

  return { videoRef, playing, toggle, enabled };
}
