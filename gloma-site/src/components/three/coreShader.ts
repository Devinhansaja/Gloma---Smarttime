/**
 * THE GLOMA CORE — original procedural raymarched scenes (WebGL1 / GLSL ES 1.0).
 *
 * One fragment shader renders every chapter of the visual story. `uScene` is a
 * continuous value; between two integer scenes the signed distance fields are
 * blended, so the core visibly morphs from one state to the next.
 *
 *   0  Hero        flowing metallic architecture (also pre-rendered to video)
 *   1  Core        a geometric object that becomes liquid metal (manifesto)
 *   2  Ecosystem   the core plus six orbiting business nodes
 *   3  AI          neural gyroid lattice around an energy nucleus
 *   4  Commerce    automated flow of goods along lit rails
 *   5  Systems     interlocking process rings carrying data packets
 *   6  Marketing   broadcast pulses radiating from a chrome sphere
 *   7  Innovation  a reflective portal tunnel driven by scroll
 *   8  Quiet       the resting core (about / FAQ)
 *   9  Horizon     monolith architecture and a rising horizon light (final CTA)
 */

export const vertexShader = /* glsl */ `
attribute vec2 aPos;
void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }
`;

export const fragmentShader = /* glsl */ `
precision highp float;

uniform vec2  uRes;
uniform float uTime;
uniform float uPhase;   // 0..1 repeating loop phase (seamless video loops)
uniform float uScene;
uniform float uLocal;   // 0..1 progress through the current section
uniform vec2  uMouse;   // -1..1
uniform vec3  uNodes[6];
uniform float uActive;  // hovered ecosystem node, -1 for none
uniform int   uSteps;
uniform float uFade;
uniform float uQuality; // 0 = low, 1 = high (reflections)
uniform float uGrain;

#define PI  3.14159265
#define TAU 6.28318530

mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float hash1(float n){ return fract(sin(n) * 43758.5453); }
float hash2(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float sdBox(vec3 p, vec3 b){ vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0); }
float sdOcta(vec3 p, float s){ p = abs(p); return (p.x + p.y + p.z - s) * 0.57735027; }
float sdTorus(vec3 p, vec2 t){ vec2 q = vec2(length(p.xz) - t.x, p.y); return length(q) - t.y; }
float sdCapsule(vec3 p, vec3 a, vec3 b, float r){ vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - r; }
float gyroid(vec3 p){ return dot(sin(p), cos(p.yzx)); }

// x = distance, y = material, z = distance to nearest emissive element
// materials: 0 chrome, 1 dark metal, 2 electric blue light, 3 cyan light, 4 white light
vec3 O(float d, float m){ return vec3(d, m, m > 1.5 ? d : 1e3); }
vec3 U(vec3 a, vec3 b){ vec3 r = a.x < b.x ? a : b; r.z = min(a.z, b.z); return r; }

/* ---------------- 0 · HERO ---------------- */
vec3 sHero(vec3 p){
  float ph = uPhase * TAU;
  p.xz *= rot(0.62);
  vec3 q = p;
  float sp = 0.5;
  float id = floor(q.x / sp + 0.5);
  q.x -= id * sp;
  float w = sin(id * 0.33 + ph) * 0.75 + sin(p.y * 0.42 + id * 0.27 + ph * 2.0) * 0.4;
  q.z -= w;
  q.xz *= rot(0.4 * sin(id * 0.6 + ph));
  float fin = sdBox(q, vec3(0.03, 9.0, 0.85)) - 0.008;
  vec3 r = O(fin * 0.4, 0.0);
  float sel = hash1(id * 3.7);
  float y0 = (fract(uPhase * (sel > 0.5 ? 1.0 : 2.0) + sel) - 0.5) * 9.0;
  float seam = sdBox(q - vec3(0.0, y0, 0.86), vec3(0.009, 0.9 + sel, 0.009));
  if (sel > 0.3) r = U(r, O(seam * 0.4, sel > 0.8 ? 3.0 : 2.0));
  r = U(r, O(p.y + 1.6, 1.0));
  return r;
}

/* ---------------- 1 · CORE (manifesto) ---------------- */
vec3 sCore(vec3 p, float k){
  vec3 q = p;
  q.xz *= rot(uTime * 0.16);
  q.xy *= rot(uTime * 0.09);
  float oct = sdOcta(q, 1.2) - 0.03;
  float sph = length(q) - 1.0 + gyroid(q * 3.2 + uTime * 0.35) * 0.075;
  float s = smoothstep(0.0, 1.0, k);
  vec3 r = O(mix(oct, sph, s) * 0.8, 0.0);
  vec3 rq = p; rq.yz *= rot(0.35); rq.xy *= rot(-0.2);
  float ring = sdTorus(rq, vec2(1.55 + 0.25 * s, 0.006 + 0.004 * s));
  r = U(r, O(ring, 2.0));
  vec3 rq2 = p; rq2.yz *= rot(-0.9 + uTime * 0.05);
  float ring2 = sdTorus(rq2, vec2(1.9 + 0.2 * s, 0.004));
  r = U(r, O(ring2, 3.0));
  return r;
}

/* ---------------- 2 · ECOSYSTEM ---------------- */
vec3 sEco(vec3 p){
  vec3 q = p;
  q.xz *= rot(uTime * 0.2);
  float core = length(q) - 0.62 + gyroid(q * 5.0 + uTime * 0.4) * 0.03;
  vec3 r = O(core * 0.85, 0.0);
  for (int i = 0; i < 6; i++) {
    vec3 n = uNodes[i];
    float act = 1.0 - step(0.5, abs(uActive - float(i)));
    r = U(r, O(length(p - n) - (0.16 + 0.07 * act), 0.0));
    r = U(r, O(sdCapsule(p, vec3(0.0), n, 0.005 + 0.007 * act), act > 0.5 ? 3.0 : 2.0));
    vec3 hp = p - n;
    r = U(r, O(sdTorus(vec3(hp.x, hp.z, hp.y), vec2(0.27 + 0.07 * act, 0.0035 + 0.003 * act)), 3.0));
  }
  return r;
}

/* ---------------- 3 · AI ---------------- */
vec3 sAI(vec3 p){
  vec3 q = p;
  q.xz *= rot(uTime * 0.12);
  q.yz *= rot(uTime * 0.07);
  float sph = length(q) - 1.3;
  float g = abs(gyroid(q * 2.9 + vec3(0.0, uTime * 0.25, 0.0))) / 2.9 - 0.02;
  vec3 r = O(max(sph, g) * 0.7, 0.0);
  r = U(r, O(length(q) - 0.42, 3.0));
  vec3 sq = q; sq.xy *= rot(0.6);
  r = U(r, O(sdTorus(sq, vec2(1.75, 0.005)), 2.0));
  return r;
}

/* ---------------- 4 · COMMERCE ---------------- */
vec3 sCommerce(vec3 p){
  vec3 q = p;
  float lane = clamp(floor(q.z + 0.5), -3.0, 3.0);
  q.z -= lane;
  float speed = 0.55 + 0.15 * mod(lane + 3.0, 3.0);
  q.x += uTime * speed + lane * 0.41;
  float cid = floor(q.x / 1.3 + 0.5);
  q.x -= cid * 1.3;
  float sz = 0.17 + 0.08 * hash1(cid * 7.1 + lane * 3.0);
  vec3 bq = q - vec3(0.0, sz + 0.02, 0.0);
  float box = sdBox(bq, vec3(sz)) - 0.025;
  vec3 r = O(box * 0.75, 0.0);
  r = U(r, O(sdBox(vec3(p.x, p.y + 0.01, q.z), vec3(40.0, 0.012, 0.34)), 1.0));
  r = U(r, O(sdBox(vec3(p.x, p.y + 0.0, abs(q.z) - 0.35), vec3(40.0, 0.005, 0.005)), mod(lane, 2.0) < 0.5 ? 2.0 : 3.0));
  return r;
}

/* ---------------- 5 · SYSTEMS ---------------- */
vec3 sSystems(vec3 p){
  vec3 q = p;
  q.xy *= rot(uTime * 0.08);
  vec3 r = O(sdOcta(q, 0.45) - 0.01, 0.0);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float R = 1.3 - fi * 0.2;
    vec3 k = q;
    k.xz *= rot(fi * PI / 3.0 + uTime * (0.18 + 0.05 * fi));
    k.xy *= rot(fi * 0.95);
    r = U(r, O(sdTorus(k, vec2(R, 0.05)), 0.0));
    float a = atan(k.z, k.x);
    float seg = TAU / 7.0;
    float aa = mod(a + uTime * (0.7 + fi * 0.25), seg) - seg * 0.5;
    float rr = length(k.xz);
    vec3 pk = vec3(rr * cos(aa) - R, k.y - 0.085, rr * sin(aa));
    r = U(r, O(length(pk) - 0.03, mod(fi, 2.0) < 0.5 ? 2.0 : 3.0));
  }
  return r;
}

/* ---------------- 6 · MARKETING ---------------- */
vec3 sMarketing(vec3 p){
  vec3 r = O(length(p - vec3(0.0, 0.15, 0.0)) - 0.5, 0.0);
  for (int i = 0; i < 4; i++) {
    float f = fract(uTime * 0.12 + float(i) * 0.25);
    float R = 0.65 + f * 3.4;
    float th = 0.016 * (1.0 - f) + 0.001;
    r = U(r, O(sdTorus(p + vec3(0.0, 0.34, 0.0), vec2(R, th)), i < 2 ? 2.0 : 3.0));
  }
  r = U(r, O(p.y + 0.35, 1.0));
  return r;
}

/* ---------------- 7 · INNOVATION TUNNEL ---------------- */
vec3 sTunnel(vec3 p){
  vec3 q = p;
  q.xy *= rot(q.z * 0.05);
  float per = 1.7;
  float id = floor(q.z / per + 0.5);
  q.z -= id * per;
  vec3 fq = q;
  fq.xy *= rot(id * 0.2 + uTime * 0.04);
  float frame = max(sdBox(fq, vec3(2.3, 2.3, 0.05)), -sdBox(fq, vec3(2.12, 2.12, 1.0))) - 0.01;
  vec3 r = O(frame * 0.8, 0.0);
  r = U(r, O(sdTorus(vec3(q.x, q.z, q.y), vec2(1.9, 0.007)), mod(id, 2.0) < 0.5 ? 2.0 : 3.0));
  return r;
}

/* ---------------- 9 · HORIZON ---------------- */
vec3 sHorizon(vec3 p){
  vec3 r = O(p.y + 1.2, 1.0);
  vec3 q = p;
  q.z += uPhase * 8.0;
  vec2 id = floor(q.xz / vec2(2.6, 4.0) + 0.5);
  q.xz -= id * vec2(2.6, 4.0);
  float h = 0.8 + 3.2 * hash2(id);
  float mono = sdBox(q - vec3(0.0, h * 0.5 - 1.2, 0.0), vec3(0.16, h * 0.5, 0.16));
  mono = max(mono, 1.6 - abs(p.x));
  r = U(r, O(mono * 0.7, 0.0));
  r = U(r, O(sdBox(vec3(abs(p.x) - 1.35, p.y + 1.19, 0.0), vec3(0.008, 0.008, 1e3)), 3.0));
  return r;
}

vec3 sceneN(vec3 p, float n){
  if (n < 0.5) return sHero(p);
  if (n < 1.5) return sCore(p, uLocal);
  if (n < 2.5) return sEco(p);
  if (n < 3.5) return sAI(p);
  if (n < 4.5) return sCommerce(p);
  if (n < 5.5) return sSystems(p);
  if (n < 6.5) return sMarketing(p);
  if (n < 7.5) return sTunnel(p);
  if (n < 8.5) return sCore(p, 1.0);
  return sHorizon(p);
}

void camN(float n, out vec3 ro, out vec3 ta){
  if (n < 0.5)      { ro = vec3(2.4 + 0.35 * sin(uPhase * TAU), -0.35, 6.8); ta = vec3(-0.4, -0.45 + 0.08 * cos(uPhase * TAU), 0.0); }
  else if (n < 1.5) { ro = vec3(-1.5, 0.15, 4.8); ta = vec3(-1.5, 0.15, 0.0); }
  else if (n < 2.5) { ro = vec3(0.0, 0.0, 5.5); ta = vec3(0.0); }
  else if (n < 3.5) { ro = vec3(1.45, 0.25, 5.9); ta = vec3(1.45, 0.0, 0.0); }
  else if (n < 4.5) { ro = vec3(3.6, 3.0, 3.8); ta = vec3(0.0, -0.2, 0.0); }
  else if (n < 5.5) { ro = vec3(-1.2, 0.6, 5.2); ta = vec3(-1.2, 0.0, 0.0); }
  else if (n < 6.5) { ro = vec3(0.0, 1.7, 4.4); ta = vec3(0.0, -0.1, 0.0); }
  else if (n < 7.5) { float z = 3.0 - uLocal * 15.0 - uTime * 0.12; ro = vec3(0.0, 0.0, z); ta = vec3(0.0, 0.0, z - 1.0); }
  else if (n < 8.5) { ro = vec3(-2.2, 0.4, 7.5); ta = vec3(-2.2, 0.0, 0.0); }
  else              { ro = vec3(0.0, -0.35, 6.0); ta = vec3(0.0, -0.3 + 0.35 * uLocal, -10.0); }
}

vec3 map(vec3 p){
  float a = floor(uScene);
  float f = uScene - a;
  vec3 A = sceneN(p, a);
  if (f < 0.002) return A;
  vec3 B = sceneN(p, a + 1.0);
  float s = smoothstep(0.0, 1.0, f);
  return vec3(mix(A.x, B.x, s), s < 0.5 ? A.y : B.y, mix(A.z, B.z, s));
}

vec3 calcNormal(vec3 p){
  const vec2 e = vec2(1.0, -1.0) * 0.0015;
  return normalize(e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x + e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x);
}

float horizonWeight(){ return clamp(1.0 - abs(uScene - 9.0), 0.0, 1.0); }

vec3 env(vec3 rd, float strips){
  float y = rd.y;
  float wH = horizonWeight();
  vec3 c = mix(vec3(0.008, 0.010, 0.016), vec3(0.03, 0.045, 0.085), smoothstep(-0.3, 0.7, y));
  float az = atan(rd.x, rd.z);
  float st = smoothstep(0.93, 1.0, cos(az * 4.0 + 0.5)) * smoothstep(-0.05, 0.35, y) * smoothstep(0.9, 0.45, y);
  c += vec3(0.72, 0.78, 0.9) * st * 0.85 * strips;
  vec3 kd = normalize(vec3(uMouse.x * 1.4, 0.45 + uMouse.y * 0.4, 0.9));
  c += vec3(0.19, 0.36, 1.0) * pow(max(dot(rd, kd), 0.0), 18.0) * (0.6 + 1.6 * strips);
  c += vec3(0.0, 0.9, 1.0) * pow(max(dot(rd, normalize(vec3(-0.9, 0.15, -0.5))), 0.0), 70.0) * 0.6 * strips;
  float hy = -0.03 + 0.12 * uLocal;
  c += vec3(0.3, 0.5, 1.0) * exp(-abs(y - hy) * 34.0) * (0.06 + 0.75 * wH);
  c += vec3(0.85, 0.93, 1.0) * pow(max(dot(rd, normalize(vec3(0.0, hy + 0.03, -1.0))), 0.0), 900.0) * wH * (0.3 + 0.9 * uLocal);
  return c;
}

vec3 emissive(float m){
  if (m < 2.5) return vec3(0.19, 0.36, 1.0) * 3.2;
  if (m < 3.5) return vec3(0.0, 0.9, 1.0) * 2.4;
  return vec3(2.6);
}

vec3 surface(vec3 p, vec3 rd, vec3 n, float m){
  if (m > 1.5) return emissive(m);
  vec3 rf = reflect(rd, n);
  float fr = pow(1.0 - max(dot(n, -rd), 0.0), 5.0);
  vec3 base = m < 0.5 ? vec3(0.62, 0.66, 0.73) : vec3(0.07, 0.08, 0.1);
  vec3 col = env(rf, 1.0) * mix(base, vec3(1.0), fr);
  vec3 L = normalize(vec3(uMouse.x * 2.0, 1.2 + uMouse.y, 1.5));
  col += base * max(dot(n, L), 0.0) * 0.05;
  if (m > 0.5) {
    float wH = horizonWeight();
    vec2 g = abs(fract((p.xz + vec2(0.0, uPhase * 8.0)) * 0.5) - 0.5);
    float line = smoothstep(0.03, 0.0, min(g.x, g.y));
    col += vec3(0.19, 0.36, 1.0) * line * 0.5 * wH;
  }
  return col;
}

void main(){
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;

  float a = floor(uScene);
  float f = smoothstep(0.0, 1.0, uScene - a);
  vec3 roA, taA, roB, taB;
  camN(a, roA, taA);
  camN(a + 1.0, roB, taB);
  vec3 ro = mix(roA, roB, f);
  vec3 ta = mix(taA, taB, f);
  float wEco = clamp(1.0 - abs(uScene - 2.0), 0.0, 1.0);
  ro.xy += uMouse * 0.22 * (1.0 - wEco);

  vec3 fw = normalize(ta - ro);
  vec3 rt = normalize(cross(fw, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(rt, fw);
  vec3 rd = normalize(uv.x * rt + uv.y * up + 1.6 * fw);

  float t = 0.0;
  vec3 h = vec3(0.0, -1.0, 1e3);
  float glow = 0.0;
  bool hit = false;
  for (int i = 0; i < 140; i++) {
    if (i >= uSteps) break;
    h = map(ro + rd * t);
    glow += exp(-h.z * 22.0) * 0.03;
    if (h.x < 0.0012 * (1.0 + t)) { hit = true; break; }
    t += h.x;
    if (t > 42.0) break;
  }

  vec3 bg = env(rd, 0.0) * mix(0.35, 1.0, horizonWeight());
  vec3 col = bg;
  if (hit) {
    vec3 p = ro + rd * t;
    vec3 n = calcNormal(p);
    col = surface(p, rd, n, h.y);
    if (uQuality > 0.5 && h.y < 1.5) {
      // one reflection bounce so chrome reflects light elements and neighbours
      vec3 rr = reflect(rd, n);
      vec3 ro2 = p + n * 0.01;
      float t2 = 0.02;
      for (int j = 0; j < 36; j++) {
        vec3 h2 = map(ro2 + rr * t2);
        if (h2.x < 0.002 * (1.0 + t2)) {
          vec3 refl = h2.y > 1.5 ? emissive(h2.y) * 0.4 : env(reflect(rr, n), 1.0) * 0.25;
          float fr = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);
          col = mix(col, refl, (h.y < 0.5 ? 0.45 : 0.7) * (0.35 + 0.65 * fr));
          break;
        }
        t2 += h2.x;
        if (t2 > 14.0) break;
      }
    }
    float fog = 1.0 - exp(-t * t * 0.0016);
    col = mix(col, bg, fog);
  }
  col += vec3(0.2, 0.45, 1.0) * glow * 0.55;

  col *= uFade;
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  col = pow(clamp(col, 0.0, 1.0), vec3(0.4545));
  vec2 vq = gl_FragCoord.xy / uRes;
  col *= 0.55 + 0.45 * pow(16.0 * vq.x * vq.y * (1.0 - vq.x) * (1.0 - vq.y), 0.22);
  col += (hash2(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) * uGrain;
  gl_FragColor = vec4(col, 1.0);
}
`;
