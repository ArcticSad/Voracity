// The ground seen from orbit (relief, long shadows, creep, the wound, night glow), its cloud and its air.
import * as THREE from 'three';
import { AMP, SEA, NOISE } from './glsl.js';
import { MAX_NODES } from './layout.js';

const HEIGHT = `uniform samplerCube tLand;
vec3 lift(vec3 d, float h){ return d * (1.0 + (h - ${SEA}) * ${AMP}); }`;

const VERT = /* glsl */`
${HEIGHT}
uniform vec4 uWound;
varying vec3 vDir, vWorld;
void main(){
  vec3 d = normalize(position);
  float h = texture(tLand, d).a;
  vec3 p = lift(d, h);
  // the wound sinks into the crust behind a swollen lip
  float x = acos(clamp(dot(d, uWound.xyz), -1.0, 1.0)) / max(uWound.w, 0.001);
  p *= 1.0 - 0.03 * (1.0 - smoothstep(0.2, 0.95, x)) + 0.008 * exp(-pow((x - 1.1) * 4.0, 2.0));
  vDir = d;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FRAG = /* glsl */`
${HEIGHT}
uniform samplerCube tData, tWarp;
uniform vec3 uSun, uCam;           // both in planet space
uniform mat3 uCloudRot;
uniform float uTime;
uniform vec4 uSeeds[${MAX_NODES}];  // direction, creep reach (radians)
uniform vec4 uTint[${MAX_NODES}];   // creep colour, 1 = the player's own
uniform vec4 uWound;               // direction, radius
uniform int uHover;
varying vec3 vDir, vWorld;
const float PI = 3.14159265;

float height(vec3 d){ return textureCube(tLand, d).a; }

void main(){
  vec3 n = normalize(vDir);
  vec4 land = textureCube(tLand, n);
  vec4 data = textureCube(tData, n);
  vec4 warp = textureCube(tWarp, n);
  vec3 q = normalize(n + warp.rgb);
  float h = land.a;
  vec3 albedo = land.rgb;
  float water = data.g;

  vec3 tx = normalize(cross(abs(n.y) < 0.95 ? vec3(0,1,0) : vec3(1,0,0), n)), ty = cross(n, tx);
  const float e = 0.0022;
  float hx = height(n + tx*e) - height(n - tx*e), hy = height(n + ty*e) - height(n - ty*e);
  vec3 slope = (tx*hx + ty*hy) / (2.0*e) * ${AMP} * 3.1;

  float spec = 0.04, rough = 24.0;
  float bump = 0.0;
  vec3 glow = vec3(0.0);
  float vein = data.r;

  // ---- creep: the mind that holds a region grows over it ----
  for (int i = 0; i < ${MAX_NODES}; i++) {
    float reach = uSeeds[i].w;
    if (reach <= 0.001) continue;
    float c = dot(q, uSeeds[i].xyz);
    if (c < 0.83) continue;
    float d = acos(clamp(c, -1.0, 1.0));
    float mine = step(0.5, uTint[i].a);
    float ragged = warp.a * 0.035;
    float body = 1.0 - smoothstep(reach*0.45, reach*1.05, d + ragged - vein*reach*0.35);
    float tendril = (1.0 - smoothstep(reach*0.8, reach*(1.55 + mine*0.35), d + ragged)) * smoothstep(0.2, 0.62, vein);
    float cover = clamp(max(body, tendril), 0.0, 1.0);
    if (cover <= 0.0) continue;
    vec3 tint = uTint[i].rgb;
    float cord = smoothstep(0.25, 0.75, vein);
    vec3 flesh = mix(tint*(0.16 - mine*0.04) + vec3(0.012, 0.004, 0.003), tint*(0.62 + mine*0.8) + mine*0.025, cord);
    flesh *= 0.8 + 0.4*smoothstep(0.2, 0.8, land.g*3.0);
    float k = cover * (mix(0.72, 0.95, mine) + cord*0.05);
    albedo = mix(albedo, flesh, k);
    bump += cord * cover * 0.9 + body*0.25;
    spec = mix(spec, 0.22, k); rough = mix(rough, 40.0, k); water *= 1.0 - k;
    // the leading edge is raw
    float front = smoothstep(0.02, 0.0, abs(d + ragged - vein*reach*0.35 - reach*0.95)) * mine;
    albedo += tint * front * 0.12;
    // while it is still spreading the edge burns bright and throws runners ahead
    float surge = mine * clamp((0.205 - reach) * 14.0, 0.0, 1.0);
    float runners = smoothstep(0.55, 0.9, vein) * (1.0 - smoothstep(reach, reach*2.3, d + ragged));
    glow += tint * surge * (front*1.1 + runners*0.55);
    float beat = 0.6 + 0.4*sin(uTime*1.6 - d*46.0);
    glow += tint * cord * cover * (0.012 + mine*0.09*beat);
  }

  // ---- the First Hunger: a festering hole in the world ----
  {
    float d = acos(clamp(dot(q, uWound.xyz), -1.0, 1.0));
    float r = uWound.w;
    if (d < r*2.4) {
      float x = (d + (warp.a - 0.5)*0.035 + (vein - 0.3)*0.02) / r;
      float pit = 1.0 - smoothstep(0.66, 1.0, x);
      float lip = exp(-pow((x - 1.05)*3.6, 2.0));
      float rot = 1.0 - smoothstep(0.9, 2.2, x);
      float cord = smoothstep(0.18, 0.6, vein);
      albedo = mix(albedo, albedo*vec3(0.34, 0.2, 0.24), rot*0.85);
      albedo = mix(albedo, vec3(0.065, 0.006, 0.022), rot*cord*0.85);
      albedo = mix(albedo, vec3(0.17, 0.02, 0.045) + vec3(0.2, 0.09, 0.06)*cord, lip*0.85);
      albedo = mix(albedo, vec3(0.006, 0.001, 0.003), pit);
      spec = mix(spec, 0.4, max(pit, lip)); rough = mix(rough, 60.0, pit);
      bump += cord*rot + lip;
      float beat = pow(0.5 + 0.5*sin(uTime*1.25), 3.0);
      float sores = smoothstep(0.55, 0.9, vein) * (1.0 - smoothstep(0.15, 0.85, x));
      glow += vec3(0.25, 0.008, 0.06) * (sores*(0.35 + 0.65*beat) + rot*cord*0.035);
      glow += vec3(0.11, 0.004, 0.03) * pit * smoothstep(0.55, 0.0, x) * (0.5 + beat);
      water *= 1.0 - rot;
    }
  }

  // the bumps of living tissue, taken from the vein field
  if (bump > 0.0) {
    float vx = textureCube(tData, n + tx*e).r - textureCube(tData, n - tx*e).r;
    float vy = textureCube(tData, n + ty*e).r - textureCube(tData, n - ty*e).r;
    slope += (tx*vx + ty*vy) * min(bump, 1.0) * 0.85;
  }
  vec3 N = normalize(n - slope * (1.0 - water));

  float mu = dot(n, uSun);
  float day = smoothstep(-0.08, 0.16, mu);
  // march toward the sun over the heightfield: low light, long shadows
  float shade = 1.0;
  if (mu > -0.08) {
    vec3 s = normalize(uSun - n*mu);
    float rise = max(mu, 0.0) / max(sqrt(1.0 - mu*mu), 0.08);
    float h0 = (h - ${SEA}) * ${AMP} * 3.6, ang = 0.0, stp = 0.0028;
    float jit = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    for (int i = 0; i < 16; i++) {
      ang += stp * (i == 0 ? 0.6 + jit*0.4 : 1.0); stp *= 1.14;
      float ray = h0 + ang*rise + ang*ang*0.5 + 0.0003;
      float t = (height(normalize(n + s*ang)) - ${SEA}) * ${AMP} * 3.6;
      shade = min(shade, clamp(1.0 - (t - ray) / (ang*0.22 + 0.001), 0.0, 1.0));
      if (shade <= 0.0) break;
    }
  }
  float cloud = textureCube(tData, uCloudRot * normalize(n + uSun*0.03)).a;
  shade *= 1.0 - cloud*0.6;

  vec3 sunCol = mix(vec3(1.0, 0.34, 0.12), vec3(1.0, 0.8, 0.58), smoothstep(0.0, 0.5, mu)) * 2.2;
  float diff = max(dot(N, uSun), 0.0);
  diff = mix(diff, pow(diff, 0.8), 0.5);
  vec3 amb = mix(vec3(0.010, 0.014, 0.026), vec3(0.14, 0.13, 0.15), smoothstep(-0.25, 0.45, mu));
  vec3 col = albedo * (sunCol * diff * (0.1 + 0.9*shade) * day + amb * (0.75 + 0.25*dot(N, n)));

  vec3 V = normalize(uCam - n);
  vec3 H = normalize(uSun + V);
  col += sunCol * pow(max(dot(N, H), 0.0), mix(rough, 180.0, water)) * mix(spec, 0.9, water) * shade * day * 0.5;
  col += water * vec3(0.05, 0.035, 0.035) * pow(1.0 - max(dot(n, V), 0.0), 3.0) * day;

  // ---- night: faint colonies of light, and the fissures that never cool ----
  float night = 1.0 - smoothstep(-0.18, 0.08, mu);
  float colony = warp.a * smoothstep(0.18, 0.7, vein) * (1.0 - water);
  float speck = step(0.72, fract(sin(dot(floor(n*330.0), vec3(12.9, 78.2, 37.7))) * 43758.5));
  col += night * colony * (0.25 + speck) * vec3(0.06, 0.23, 0.16) * (0.8 + 0.2*sin(uTime*0.7 + warp.a*20.0));
  col += data.b * vec3(1.25, 0.2, 0.025) * (0.45 + night*0.7) * (0.75 + 0.25*sin(uTime*0.9 + n.x*40.0));
  col += glow * (0.6 + night*1.4);

  // ---- hover: trace the region's border ----
  if (uHover >= 0) {
    float d = acos(clamp(dot(q, uSeeds[uHover].xyz), -1.0, 1.0));
    float other = PI;
    for (int i = 0; i < ${MAX_NODES}; i++) {
      if (i == uHover || uTint[i].a < -0.5) continue;
      other = min(other, acos(clamp(dot(q, uSeeds[i].xyz), -1.0, 1.0)));
    }
    float edge = min(0.17 - d, (other - d)*0.5);
    float w = fwidth(edge)*1.4 + 0.0009;
    float line = 1.0 - smoothstep(w*0.5, w*1.5, abs(edge - w));
    col = mix(col, vec3(0.85, 0.62, 0.3), line*0.85);
    col *= 1.0 + smoothstep(0.0, 0.02, edge)*0.08;
    col += vec3(0.02, 0.014, 0.008) * smoothstep(0.0, 0.01, edge);
  }

  // dust in the air thickens toward the limb
  float limb = pow(1.0 - max(dot(n, V), 0.0), 3.2);
  vec3 dust = mix(vec3(0.5, 0.16, 0.07), vec3(0.27, 0.24, 0.24), smoothstep(0.05, 0.5, mu));
  col = mix(col, dust*0.75, limb * 0.75 * smoothstep(-0.12, 0.3, mu));
  gl_FragColor = vec4(col, 1.0);
}`;

const CLOUD_FRAG = /* glsl */`
uniform samplerCube tData; uniform vec3 uSun, uCam; uniform mat3 uCloudRot; uniform float uThick;
varying vec3 vDir;
void main(){
  vec3 n = normalize(vDir);
  float a = textureCube(tData, uCloudRot * n).a;
  float toSun = textureCube(tData, uCloudRot * normalize(n + uSun*0.022)).a;
  float mu = dot(n, uSun);
  vec3 V = normalize(uCam - n*1.035);
  float limb = 1.0 - max(dot(n, V), 0.0);
  vec3 lit = mix(vec3(0.8, 0.3, 0.13), vec3(0.72, 0.63, 0.53), smoothstep(0.0, 0.45, mu));
  vec3 col = lit * smoothstep(-0.1, 0.25, mu) * (1.0 - toSun*0.45) + vec3(0.012, 0.015, 0.024);
  float alpha = min(1.0, a * (0.25 + a*0.5 + limb*0.15) * uThick) * smoothstep(0.02, 0.22, dot(n, V));
  gl_FragColor = vec4(col, alpha);
}`;

const AIR_FRAG = /* glsl */`
uniform vec3 uSun, uCam; uniform mat3 uCloudRot; varying vec3 vDir;
void main(){
  // nearest approach of the view ray to the planet's centre
  vec3 p = normalize(vDir) * 1.16;
  vec3 r = normalize(p - uCam);
  vec3 c = uCam - r*dot(uCam, r);
  float b = length(c);
  float dens = exp(-max(b - 1.0, 0.0) / 0.019) * smoothstep(1.16, 1.09, b) * smoothstep(0.97, 1.0, b);
  float mu = dot(c / b, uSun);
  vec3 col = mix(vec3(0.62, 0.16, 0.05), vec3(0.42, 0.37, 0.36), smoothstep(0.0, 0.55, mu));
  float lit = smoothstep(-0.28, 0.3, mu);
  float fwd = pow(max(dot(r, uSun), 0.0), 6.0);
  gl_FragColor = vec4(col * dens * (lit*0.36 + fwd*0.6) + vec3(0.006, 0.011, 0.02)*dens, 1.0);
}`;

const SHELL_VERT = 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }';

/** a sphere from six subdivided cube faces: even triangles, no seam at the poles */
export function cubeSphere(seg, radius = 1) {
  const g = new THREE.BoxGeometry(2, 2, 2, seg, seg, seg);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const x2 = v.x * v.x, y2 = v.y * v.y, z2 = v.z * v.z;
    v.set(v.x * Math.sqrt(1 - y2 / 2 - z2 / 2 + y2 * z2 / 3), v.y * Math.sqrt(1 - z2 / 2 - x2 / 2 + z2 * x2 / 3), v.z * Math.sqrt(1 - x2 / 2 - y2 / 2 + x2 * y2 / 3)).multiplyScalar(radius);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  return g;
}

export function createSurface(maps) {
  const group = new THREE.Group();
  const shared = {
    tLand: { value: maps.land.texture }, tData: { value: maps.data.texture }, tWarp: { value: maps.warp.texture },
    uSun: { value: new THREE.Vector3() }, uCam: { value: new THREE.Vector3() }, uCloudRot: { value: new THREE.Matrix3() },
    uTime: { value: 0 }, uThick: { value: 1 }, uHover: { value: -1 }, uWound: { value: new THREE.Vector4(0, 0, -1, 0.1) },
    uSeeds: { value: Array.from({ length: MAX_NODES }, () => new THREE.Vector4(0, 0, -1, 0)) },
    uTint: { value: Array.from({ length: MAX_NODES }, () => new THREE.Vector4(0, 0, 0, -1)) },
  };
  const mat = (vertexShader, fragmentShader, extra) => new THREE.ShaderMaterial({ uniforms: shared, vertexShader, fragmentShader, ...extra });
  const ground = new THREE.Mesh(cubeSphere(224), mat(VERT, FRAG));
  const cloud = new THREE.Mesh(cubeSphere(64, 1.035), mat(SHELL_VERT, CLOUD_FRAG, { transparent: true, depthWrite: false }));
  const air = new THREE.Mesh(cubeSphere(48, 1.16), mat(SHELL_VERT, AIR_FRAG, { transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending }));
  cloud.renderOrder = 3;
  air.renderOrder = 4;
  group.add(ground, cloud, air);
  return {
    group, uniforms: shared, cloud,
    dispose() { for (const m of group.children) { m.geometry.dispose(); m.material.dispose(); } },
  };
}
export { NOISE };
