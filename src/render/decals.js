// Map-wide decal layer: splats are drawn into a render target that the terrain shader samples.
import * as THREE from 'three';

const KINDS = { blood: 0, scorch: 1, acid: 2, crack: 3, track: 4 };
const MAX = 256;

const VERT = `
attribute vec4 iPos; attribute vec2 iKind; uniform vec2 uMap;
varying vec2 vP; varying vec2 vKind;
void main(){
  float c = cos(iPos.w), s = sin(iPos.w);
  vP = position.xy; vKind = iKind;
  vec2 w = iPos.xy + mat2(c, s, -s, c) * position.xy * iPos.z * 1.5;
  gl_Position = vec4(w / uMap * 2.0 - 1.0, 0.0, 1.0);
}`;
const FRAG = `
varying vec2 vP; varying vec2 vKind;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+1.0), f.x), f.y); }
float fb(vec2 p){ return n(p)*0.55 + n(p*2.3)*0.3 + n(p*5.1)*0.15; }
void main(){
  vec2 p = vP * 1.5; float seed = vKind.y * 37.0; int k = int(vKind.x + 0.5);
  float r = length(p), ang = atan(p.y, p.x);
  float edge = r + (fb(p*2.6 + seed) - 0.5) * 0.9;
  vec3 col; float a;
  if (k == 0 || k == 2) {
    a = smoothstep(0.75, 0.55, edge);
    float spray = smoothstep(0.62, 0.75, fb(vec2(ang*5.0 + seed, r*1.6))) * smoothstep(1.45, 0.7, r);
    float drops = smoothstep(0.72, 0.8, n(p*7.0 + seed)) * smoothstep(1.4, 0.6, r);
    a = max(a, max(spray*0.8, drops));
    a *= 0.6 + 0.4 * fb(p*4.0 - seed);
    col = k == 0 ? mix(vec3(0.16,0.012,0.006), vec3(0.075,0.006,0.004), fb(p*3.0+seed))
                 : mix(vec3(0.13,0.11,0.018), vec3(0.055,0.05,0.01), fb(p*3.0+seed));
    a *= 0.92;
  } else if (k == 1) {
    float rays = fb(vec2(ang*4.0 + seed, 1.0));
    a = smoothstep(1.05 + rays*0.4, 0.15, edge) * (0.65 + 0.35*fb(p*6.0+seed));
    col = mix(vec3(0.012,0.008,0.006), vec3(0.07,0.045,0.03), smoothstep(0.2, 1.0, r));
    a *= 0.93;
  } else if (k == 3) {
    float w = (fb(p*3.0 + seed) - 0.5) * 2.0;
    float l = abs(sin((ang + w*0.5) * 3.5 + seed));
    a = smoothstep(0.14, 0.02, l * (r + 0.15)) * smoothstep(1.15, 0.2, r);
    a = max(a, smoothstep(0.35, 0.1, edge)*0.6);
    col = vec3(0.012,0.008,0.005);
  } else {
    float two = min(length((p - vec2(0.0, 0.45)) * vec2(1.0, 1.9)), length((p + vec2(0.0, 0.45)) * vec2(1.0, 1.9)));
    a = smoothstep(0.6, 0.3, two + (fb(p*5.0+seed)-0.5)*0.3) * 0.4;
    col = vec3(0.03,0.02,0.012);
  }
  a *= smoothstep(1.5, 1.3, r);
  // store sRGB-ish (sqrt) premultiplied to keep precision in 8 bits
  gl_FragColor = vec4(sqrt(col) * a, a);
}`;

export class Decals {
  constructor(renderer, W = 112, H = 112, size = 2048) {
    this.renderer = renderer;
    this.target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, type: THREE.HalfFloatType });
    this.target.texture.anisotropy = 4;
    this.scene = new THREE.Scene();
    this.cam = new THREE.Camera();
    const geo = new THREE.InstancedBufferGeometry();
    const plane = new THREE.PlaneGeometry(2, 2);
    geo.index = plane.index;
    geo.setAttribute('position', plane.attributes.position);
    this.iPos = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
    this.iKind = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2);
    geo.setAttribute('iPos', this.iPos);
    geo.setAttribute('iKind', this.iKind);
    geo.instanceCount = 0;
    this.geo = geo;
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, uniforms: { uMap: { value: new THREE.Vector2(W, H) } },
      depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    // fade: scale a little and subtract a sliver now and then, so stains keep their colour
    // and are gone after two to three minutes
    this.fadeScene = new THREE.Scene();
    const fadeMat = (fs, extra) => new THREE.ShaderMaterial({
      vertexShader: 'void main(){ gl_Position = vec4(position.xy,0.0,1.0); }',
      fragmentShader: fs, depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, ...extra,
    });
    const scale = new THREE.Mesh(plane, fadeMat('void main(){ gl_FragColor = vec4(0.991); }',
      { blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor }));
    const trim = new THREE.Mesh(plane, fadeMat('void main(){ gl_FragColor = vec4(0.0012); }',
      { blendEquation: THREE.ReverseSubtractEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
    scale.renderOrder = 0; trim.renderOrder = 1;
    this.fadeScene.add(scale, trim);
    this.count = 0;
    this.seed = 1;
    this.cleared = false;
    this.lastFade = performance.now();
  }
  get texture() { return this.target.texture; }
  add(kind, x, y, r = 0.6, rot = null) {
    if (this.count >= MAX) return;
    const i = this.count++;
    this.seed = (this.seed * 16807) % 2147483647;
    const s = this.seed / 2147483647;
    this.iPos.setXYZW(i, x, y, r, rot ?? s * 6.283);
    this.iKind.setXY(i, KINDS[kind] ?? 0, s);
  }
  update() {
    const now = performance.now();
    const fade = now - this.lastFade > 1500;
    if (this.cleared && !this.count && !fade) return;
    const r = this.renderer;
    const prevTarget = r.getRenderTarget(), prevAuto = r.autoClear;
    r.setRenderTarget(this.target);
    r.autoClear = false;
    if (!this.cleared) {
      const c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha();
      r.setClearColor(0x000000, 0);
      r.clear(true, false, false);
      r.setClearColor(c, a);
      this.cleared = true;
    }
    if (fade) { r.render(this.fadeScene, this.cam); this.lastFade = now; }
    if (this.count) {
      this.geo.instanceCount = this.count;
      this.iPos.needsUpdate = true;
      this.iKind.needsUpdate = true;
      r.render(this.scene, this.cam);
      this.count = 0;
    }
    r.autoClear = prevAuto;
    r.setRenderTarget(prevTarget);
  }
  clear() { this.cleared = false; this.count = 0; }
  dispose() { this.target.dispose(); this.geo.dispose(); }
}
export const createDecals = (ctx, world) => new Decals(ctx.renderer, world.W, world.H);
