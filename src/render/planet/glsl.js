// Shared GLSL for the planet: simplex noise, the region warp, the battle colour grade.
export const AMP = 0.042; // relief as a fraction of the planet radius
export const SEA = 0.34;

export const NOISE = /* glsl */`
vec3 mod289(vec3 x){ return x - floor(x/289.0)*289.0; }
vec4 mod289(vec4 x){ return x - floor(x/289.0)*289.0; }
vec4 permute(vec4 x){ return mod289(((x*34.0)+1.0)*x); }
float snoise(vec3 v){
  const vec2 C = vec2(1.0/6.0, 1.0/3.0);
  vec3 i = floor(v + dot(v, C.yyy)), x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz), l = 1.0 - g, i1 = min(g.xyz, l.zxy), i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx, x2 = x0 - i2 + C.yyy, x3 = x0 - 0.5;
  i = mod289(i);
  vec4 p = permute(permute(permute(i.z + vec4(0.0,i1.z,i2.z,1.0)) + i.y + vec4(0.0,i1.y,i2.y,1.0)) + i.x + vec4(0.0,i1.x,i2.x,1.0));
  vec4 j = p - 49.0*floor(p/49.0), x_ = floor(j/7.0), y_ = floor(j - 7.0*x_);
  vec4 x = x_*(2.0/7.0) + 0.5/7.0 - 1.0, y = y_*(2.0/7.0) + 0.5/7.0 - 1.0, h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy), b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0)*2.0+1.0, s1 = floor(b1)*2.0+1.0, sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy, a1 = b1.xzyw + s1.xzyw*sh.zzww;
  vec3 g0 = vec3(a0.xy,h.x), g1 = vec3(a0.zw,h.y), g2 = vec3(a1.xy,h.z), g3 = vec3(a1.zw,h.w);
  vec4 n = 1.79284291400159 - 0.85373472095314*vec4(dot(g0,g0),dot(g1,g1),dot(g2,g2),dot(g3,g3));
  g0*=n.x; g1*=n.y; g2*=n.z; g3*=n.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)), 0.0);
  m = m*m;
  return 42.0*dot(m*m, vec4(dot(g0,x0),dot(g1,x1),dot(g2,x2),dot(g3,x3)));
}
float fbm(vec3 p, int oct){
  float a = 0.5, s = 0.0;
  for (int i = 0; i < oct; i++) { s += a*snoise(p); p = p*2.03 + vec3(11.7, 3.1, 7.9); a *= 0.52; }
  return s;
}
vec3 regionWarp(vec3 p){
  return vec3(fbm(p*3.1, 4), fbm(p*3.1 + 19.0, 4), fbm(p*3.1 + 41.0, 4)) * 0.11;
}
`;

// the same tone curve and grade as the battle renderer (engine.js), so the atlas and the field match
export const GRADE_FRAG = /* glsl */`
uniform sampler2D tColor, tNoise; uniform float uTime, uVeil; uniform vec3 uVeilCol; uniform vec2 uCentre;
varying vec2 vUv;
vec3 tone(vec3 c){
  float peak = max(c.r, max(c.g, c.b));
  if (peak <= 0.62) return c;
  float np = 1.0 - 0.1444 / (peak - 0.24);
  c *= np / peak;
  return mix(c, vec3(np), 1.0 - 1.0 / (0.16 * (peak - np) + 1.0));
}
vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
void main(){
  vec3 c = srgb(tone(texture2D(tColor, vUv).rgb * 1.18));
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(lum), c, 0.88);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.25);
  c *= mix(vec3(1.0), vec3(1.035, 1.005, 0.95), smoothstep(0.45, 0.95, lum));
  c += vec3(-0.002, 0.002, 0.012) * (1.0 - smoothstep(0.0, 0.45, lum));
  vec2 q = vUv - 0.5;
  c *= 1.0 - 0.2 * smoothstep(0.38, 0.85, length(q * vec2(1.05, 1.0)));
  if (uVeil > 0.0) {
    // falling through cloud: ragged banks rush outward from the landing point
    vec2 d = vUv - uCentre;
    float r = length(d), a = atan(d.y, d.x);
    float n = texture2D(tNoise, vec2(a * 0.955, log(r + 0.03) * 0.55 - uTime * 0.9)).r;
    float m = texture2D(tNoise, d * (1.7 - uVeil) + 0.37).r;
    float k = smoothstep(1.05 - uVeil * 1.35, 1.25 - uVeil * 0.6, n * 0.55 + m * 0.45 + r * 0.25);
    c = mix(c, uVeilCol * (0.35 + 1.0 * m + 0.6 * n * n), clamp(k + smoothstep(0.75, 1.0, uVeil) * 0.6, 0.0, 1.0));
    c = mix(c, vec3(0.047, 0.031, 0.024), smoothstep(0.84, 1.0, uVeil));
  }
  float g = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 91.7, vec2(12.9898, 78.233))) * 43758.5453);
  c += (g - 0.5) * 0.025;
  gl_FragColor = vec4(c, 1.0);
}`;
