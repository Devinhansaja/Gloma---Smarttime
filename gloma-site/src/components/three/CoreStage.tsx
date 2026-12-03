"use client";

import { useEffect, useRef, useState } from "react";
import { fragmentShader, vertexShader } from "./coreShader";
import { onTier, projectNodes, setTier, stageState, updateNodes, type StageTier } from "@/lib/stage";

type Settings = { scale: number; steps: number; quality: number };
const TIERS: Record<"high" | "low", Settings> = {
  high: { scale: 0.8, steps: 110, quality: 1 },
  low: { scale: 0.5, steps: 64, quality: 0 },
};

function detectTier(): StageTier {
  if (typeof window === "undefined") return "fallback";
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return "fallback";
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return "fallback";
  const probe = document.createElement("canvas");
  const gl = probe.getContext("webgl") as WebGLRenderingContext | null;
  if (!gl) return "fallback";
  const dbg = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : "";
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  if (/swiftshader|llvmpipe|software/i.test(renderer)) return "fallback";
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const cores = navigator.hardwareConcurrency || 4;
  if (coarse || window.innerWidth < 900 || cores <= 4) return "low";
  return "high";
}

/** Reads which section is under the viewport centre and how far through it the visitor is. */
function readScroll() {
  const vh = window.innerHeight;
  const mid = vh / 2;
  const els = document.querySelectorAll<HTMLElement>("[data-scene]");
  for (const el of els) {
    const r = el.getBoundingClientRect();
    if (r.top <= mid && r.bottom > mid) {
      const scene = parseFloat(el.dataset.scene || "-1");
      const local = r.height > vh * 1.05 ? -r.top / (r.height - vh) : (mid - r.top) / r.height;
      return { scene, local: Math.min(1, Math.max(0, local)) };
    }
  }
  return { scene: -1, local: 0 };
}

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(s) || "shader compile failed");
  }
  return s;
}

export function createRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, depth: false, powerPreference: "high-performance", preserveDrawingBuffer: true });
  if (!gl) throw new Error("WebGL unavailable");
  const prog = gl.createProgram()!;
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, vertexShader));
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, fragmentShader));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || "link failed");
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const U = {
    res: u("uRes"), time: u("uTime"), phase: u("uPhase"), scene: u("uScene"), local: u("uLocal"),
    mouse: u("uMouse"), nodes: u("uNodes"), active: u("uActive"), steps: u("uSteps"), fade: u("uFade"),
    quality: u("uQuality"), grain: u("uGrain"),
  };
  return {
    gl,
    draw(p: {
      w: number; h: number; time: number; phase: number; scene: number; local: number; mx: number; my: number;
      nodes: Float32Array; active: number; steps: number; fade: number; quality: number; grain: number;
    }) {
      if (canvas.width !== p.w || canvas.height !== p.h) { canvas.width = p.w; canvas.height = p.h; }
      gl.viewport(0, 0, p.w, p.h);
      gl.uniform2f(U.res, p.w, p.h);
      gl.uniform1f(U.time, p.time);
      gl.uniform1f(U.phase, p.phase);
      gl.uniform1f(U.scene, p.scene);
      gl.uniform1f(U.local, p.local);
      gl.uniform2f(U.mouse, p.mx, p.my);
      gl.uniform3fv(U.nodes, p.nodes);
      gl.uniform1f(U.active, p.active);
      gl.uniform1i(U.steps, p.steps);
      gl.uniform1f(U.fade, p.fade);
      gl.uniform1f(U.quality, p.quality);
      gl.uniform1f(U.grain, p.grain);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() { gl.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}

const POSTERS: Record<number, string> = {
  1: "/posters/scene-1.webp", 2: "/posters/scene-2.webp",
};

/** Lightweight stage for reduced motion, low-power and no-WebGL devices: one still per chapter. */
function PosterStage() {
  const [scene, setScene] = useState(-1);
  const [seen, setSeen] = useState<number[]>([]);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = 0;
      const s = Math.round(readScroll().scene);
      stageState.target = s;
      setScene(s);
      if (POSTERS[s]) setSeen((prev) => (prev.includes(s) ? prev : [...prev, s]));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(tick); };
    tick();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); cancelAnimationFrame(raf); };
  }, []);
  return (
    <div className="stage stage--poster" aria-hidden="true" data-visible={scene > 0 ? "true" : "false"}>
      {Object.entries(POSTERS).map(([k, url]) => (
        // Only the active chapter's image is requested; others stay unloaded.
        <div key={k} className="stage__poster" data-on={String(Number(k) === scene)} style={seen.includes(Number(k)) ? { backgroundImage: `url(${url})` } : undefined} />
      ))}
      <div className="stage__veil" data-dim={scene === 8 ? "true" : "false"} />
    </div>
  );
}

export default function CoreStage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tier, setTierState] = useState<StageTier>("pending");

  useEffect(() => {
    const off = onTier(() => setTierState(stageState.tier));
    // Defer GPU work until the browser is idle after first paint.
    const start = () => setTier(detectTier());
    const hasIdle = "requestIdleCallback" in window;
    const id = hasIdle ? window.requestIdleCallback(start, { timeout: 1800 }) : window.setTimeout(start, 600);
    return () => { off(); if (hasIdle) window.cancelIdleCallback(id); else clearTimeout(id); };
  }, []);

  useEffect(() => {
    if (tier !== "high" && tier !== "low") return;
    const canvas = canvasRef.current!;
    // The shader is compiled lazily, the first time a 3D chapter is actually reached,
    // so visitors who only see the hero never pay for it.
    let renderer: ReturnType<typeof createRenderer> | null = null;
    let failed = false;

    // Section geometry is only re-read after scroll / resize / layout changes, not every frame.
    let dirty = true;
    let cached = { scene: -1, local: 0 };
    const markDirty = () => { dirty = true; };
    window.addEventListener("scroll", markDirty, { passive: true });
    window.addEventListener("resize", markDirty);
    const ro = new ResizeObserver(markDirty);
    ro.observe(document.body);

    const settings: Settings = { ...TIERS[tier] };
    let raf = 0;
    let last = performance.now();
    let time = 0;
    let fade = 0;
    let jumping = false;
    let visible = false;
    let angle = 0;
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    const perf = { frames: 0, total: 0 };

    const onMove = (e: PointerEvent) => {
      mouse.tx = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.ty = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    const degrade = () => {
      if (settings.scale > 0.5) settings.scale = Math.max(0.45, settings.scale - 0.15);
      else if (settings.quality > 0) settings.quality = 0;
      else if (settings.steps > 56) settings.steps = 56;
      else { setTier("fallback"); return false; }
      perf.frames = 0; perf.total = 0;
      return true;
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (document.hidden) return;

      if (dirty) { cached = readScroll(); dirty = false; }
      const { scene: target, local } = cached;
      stageState.target = target;
      stageState.local += (local - stageState.local) * (1 - Math.exp(-dt * 8));

      const wantVisible = target >= 0;
      if (wantVisible !== visible) { visible = wantVisible; canvas.dataset.visible = String(visible); }
      // stop drawing once the stage is fully hidden behind hero / footer
      if (!visible && fade < 0.01) { fade = 0; return; }

      if (!renderer) {
        if (!wantVisible || failed) return;
        try { renderer = createRenderer(canvas); }
        catch (e) { failed = true; console.warn("[stage] falling back:", e); setTier("fallback"); return; }
      }

      if (wantVisible) {
        if (stageState.scene < 0) { stageState.scene = target; fade = 0; }
        const far = Math.abs(target - stageState.scene) > 1.15;
        if (far) jumping = true;
        if (jumping) {
          fade -= dt * 3.5;
          if (fade <= 0) { fade = 0; stageState.scene = target; jumping = false; }
        } else {
          stageState.scene += (target - stageState.scene) * (1 - Math.exp(-dt * 3));
          if (Math.abs(target - stageState.scene) < 0.001) stageState.scene = target;
          fade = Math.min(1, fade + dt * 1.6);
        }
      } else {
        fade = Math.max(0, fade - dt * 2);
      }

      time += dt;
      mouse.x += (mouse.tx - mouse.x) * (1 - Math.exp(-dt * 3));
      mouse.y += (mouse.ty - mouse.y) * (1 - Math.exp(-dt * 3));
      if (!stageState.hoverPause) angle += dt * 0.12;
      const W = window.innerWidth, H = window.innerHeight;
      updateNodes(angle, W / H);
      projectNodes(W, H);
      stageState.frameListeners.forEach((l) => l());

      const dim = Math.abs(stageState.scene - 8) < 0.5 ? 0.45 : 1;
      const scale = settings.scale;
      renderer.draw({
        w: Math.max(2, Math.round(Math.min(W * scale, 1700))),
        h: Math.max(2, Math.round(Math.min(H * scale, 1700 * (H / W)))),
        time, phase: (time / 12) % 1, scene: Math.max(0, stageState.scene), local: stageState.local,
        mx: mouse.x, my: mouse.y, nodes: stageState.nodes, active: stageState.active,
        steps: settings.steps, fade: fade * dim, quality: settings.quality, grain: 0.035,
      });
      // adaptive quality: watch real frame intervals for the first few seconds of each setting
      if (perf.frames < 120) {
        perf.frames++;
        perf.total += dt * 1000;
        if (perf.frames === 120 && perf.total / 120 > 24) degrade();
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("scroll", markDirty);
      window.removeEventListener("resize", markDirty);
      ro.disconnect();
      renderer?.dispose();
    };
  }, [tier]);

  if (tier === "fallback") return <PosterStage />;
  return <canvas ref={canvasRef} className="stage stage--gl" aria-hidden="true" data-visible="false" />;
}
