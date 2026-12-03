"use client";

import { useEffect, useRef } from "react";
import { createRenderer } from "@/components/three/CoreStage";
import { stageState, updateNodes } from "@/lib/stage";

declare global {
  interface Window { __renderFrame?: (o: { scene: number; time: number; phase: number; local: number }) => boolean }
}

export default function RenderClient() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const w = Number(q.get("w") || 1280), h = Number(q.get("h") || 720), ss = Number(q.get("ss") || 1.5);
    const c = ref.current!;
    c.style.width = w + "px";
    c.style.height = h + "px";
    const r = createRenderer(c);
    window.__renderFrame = ({ scene, time, phase, local }) => {
      updateNodes(time * 0.12 + 0.35, w / h);
      r.draw({
        w: Math.round(w * ss), h: Math.round(h * ss), time, phase, scene, local, mx: 0.15, my: 0.1,
        nodes: stageState.nodes, active: -1, steps: 140, fade: 1, quality: 1, grain: 0.012,
      });
      r.gl.finish();
      return true;
    };
    document.body.dataset.ready = "1";
  }, []);
  return <canvas ref={ref} id="render" style={{ position: "fixed", left: 0, top: 0, display: "block" }} />;
}
