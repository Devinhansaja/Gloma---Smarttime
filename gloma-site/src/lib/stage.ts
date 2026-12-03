/**
 * Shared state between the fixed WebGL stage and the sections above it.
 * Kept outside React so the render loop never triggers re-renders.
 */
export type StageTier = "pending" | "high" | "low" | "fallback";

export type NodeScreen = { x: number; y: number; depth: number; visible: boolean };

type Listener = () => void;

export const ECO_CAMERA_Z = 5.5;
export const ECO_FOCAL = 1.6;

export const stageState = {
  tier: "pending" as StageTier,
  /** continuous scene value currently rendered */
  scene: -1,
  /** scene requested by the section under the viewport centre (-1 = stage hidden) */
  target: -1,
  local: 0,
  active: -1,
  hoverPause: false,
  nodes: new Float32Array(18),
  screen: Array.from({ length: 6 }, () => ({ x: 0, y: 0, depth: 1, visible: false })) as NodeScreen[],
  frameListeners: new Set<Listener>(),
  tierListeners: new Set<Listener>(),
};

export function setTier(t: StageTier) {
  if (stageState.tier === t) return;
  stageState.tier = t;
  stageState.tierListeners.forEach((l) => l());
}

export function onTier(l: Listener) {
  stageState.tierListeners.add(l);
  return () => void stageState.tierListeners.delete(l);
}

export function onFrame(l: Listener) {
  stageState.frameListeners.add(l);
  return () => void stageState.frameListeners.delete(l);
}

/**
 * Positions of the six ecosystem nodes on a tilted orbit.
 * The same values are sent to the shader and projected to screen space so the
 * HTML buttons sit exactly on the rendered 3D nodes.
 */
export function updateNodes(angle: number, aspect: number) {
  const R = Math.min(1.95, 1.95 * (aspect / 1.65));
  const tilt = 0.42;
  for (let i = 0; i < 6; i++) {
    const a = angle + (i / 6) * Math.PI * 2;
    const x = R * Math.cos(a);
    const z0 = R * Math.sin(a);
    const bob = Math.sin(angle * 2.0 + i * 1.7) * 0.08;
    stageState.nodes[i * 3] = x;
    stageState.nodes[i * 3 + 1] = -z0 * Math.sin(tilt) + bob - 0.18;
    stageState.nodes[i * 3 + 2] = z0 * Math.cos(tilt) * 0.9;
  }
}

export function projectNodes(width: number, height: number) {
  for (let i = 0; i < 6; i++) {
    const x = stageState.nodes[i * 3];
    const y = stageState.nodes[i * 3 + 1];
    const z = stageState.nodes[i * 3 + 2];
    const depth = ECO_CAMERA_Z - z;
    const u = (x * ECO_FOCAL) / depth;
    const v = (y * ECO_FOCAL) / depth;
    const s = stageState.screen[i];
    s.x = width / 2 + u * height;
    s.y = height / 2 - v * height;
    s.depth = depth;
  }
}
