"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Sources = {
  landscape: { av1?: string; webm?: string; mp4: string };
  portrait: { webm?: string; mp4: string };
};

/**
 * Background video policy:
 *  - never rendered for prefers-reduced-motion or Save-Data visitors (poster only)
 *  - picks portrait or landscape cut and the best codec the browser supports
 *  - eager videos start after first paint; others load only when near the viewport
 *  - pauses whenever off-screen; respects the visitor's own pause choice
 */
export function useBackgroundVideo(sources: Sources, { eager = false } = {}) {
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

    const pick = () => {
      const portrait = window.innerWidth / window.innerHeight < 0.8;
      const set = portrait ? sources.portrait : sources.landscape;
      const av1 = "av1" in set ? (set as { av1?: string }).av1 : undefined;
      if (av1 && v.canPlayType('video/webm; codecs="av01.0.08M.08"') === "probably") return av1;
      if (set.webm && v.canPlayType('video/webm; codecs="vp9"')) return set.webm;
      return set.mp4;
    };

    const load = () => {
      if (loaded) return;
      loaded = true;
      v.src = pick();
      v.load();
    };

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
      { rootMargin: eager ? "0px" : "60% 0px" },
    );
    const section = v.closest("section") ?? v;

    let started = false;
    const begin = () => { if (started) return; started = true; io.observe(section); };
    const kick = ["pointerdown", "touchstart", "scroll", "keydown"] as const;
    let timer = 0;
    const onKick = () => { kick.forEach((k) => window.removeEventListener(k, onKick)); window.clearTimeout(timer); begin(); };
    if (eager) {
      // Phones / small screens: the poster (a frame of the same footage) stays until the visitor
      // interacts or the page has settled, so video decoding never competes with start-up.
      const light = window.matchMedia("(pointer: coarse), (max-width: 767px)").matches;
      const after = () => {
        if (!light) { setTimeout(begin, 150); return; }
        kick.forEach((k) => window.addEventListener(k, onKick, { passive: true, once: true }));
        timer = window.setTimeout(onKick, 6000);
      };
      // let the poster (LCP) paint first
      if (document.readyState === "complete") after();
      else window.addEventListener("load", after, { once: true });
    } else begin();

    return () => {
      kick.forEach((k) => window.removeEventListener(k, onKick));
      window.clearTimeout(timer);
      io.disconnect();
      v.removeEventListener("playing", onPlaying);
      v.removeEventListener("pause", onPause);
    };
  }, [enabled, eager, sources]);

  const toggle = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) { userPaused.current = false; v.play().catch(() => {}); }
    else { userPaused.current = true; v.pause(); }
  }, []);

  return { videoRef, playing, toggle, enabled };
}
