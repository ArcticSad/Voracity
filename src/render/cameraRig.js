// Oblique RTS camera with damped pan / zoom / rotate.
import * as THREE from 'three';

const PITCH = THREE.MathUtils.degToRad(50);
const MIN_D = 18, MAX_D = 75;
const clamp = THREE.MathUtils.clamp;

export class CameraRig {
  /** @param camera PerspectiveCamera @param opts {W,H,heightAt,domElement} */
  constructor(camera, opts = {}) {
    this.camera = camera;
    this.W = opts.W || 112;
    this.H = opts.H || 112;
    this.heightAt = opts.heightAt || (() => 0);
    this.dom = opts.domElement || null;
    this.x = this.tx = this.W / 2;
    this.y = this.ty = this.H / 2;
    this.dist = this.tdist = 42;
    this.yaw = this.tyaw = Math.PI / 4;
    this.pitch = PITCH;
    this.groundY = this.heightAt(this.x, this.y);
    this._ray = new THREE.Vector3();
    this.apply();
  }
  setBounds(W, H) { this.W = W; this.H = H; this._clamp(); }
  _clamp() {
    this.tx = clamp(this.tx, 2, this.W - 2);
    this.ty = clamp(this.ty, 2, this.H - 2);
  }
  /** move by screen-relative amounts in tiles: dx right, dy towards the bottom of the screen */
  pan(dx, dy) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.tx += dx * c + dy * s;
    this.ty += -dx * s + dy * c;
    this._clamp();
  }
  /** pan by a screen drag in pixels */
  panPixels(dx, dy) {
    const h = this.dom?.clientHeight || window.innerHeight;
    const k = (2 * this.dist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / h;
    this.pan(-dx * k, -dy * k / Math.sin(this.pitch));
  }
  /** positive zooms out (wheel deltaY sign); +-1 is one notch */
  zoom(delta) {
    const n = Math.abs(delta) > 10 ? delta / 100 : delta;
    this.tdist = clamp(this.tdist * Math.pow(1.13, n), MIN_D, MAX_D);
  }
  rotate(rad) { this.tyaw += rad; }
  resetYaw() { this.tyaw = Math.PI / 4; }
  focus(x, y, immediate = false) {
    this.tx = x; this.ty = y; this._clamp();
    if (immediate) { this.x = this.tx; this.y = this.ty; this.groundY = this.heightAt(this.x, this.y); this.apply(); }
  }
  setZoom(d, immediate = false) {
    this.tdist = clamp(d, MIN_D, MAX_D);
    if (immediate) { this.dist = this.tdist; this.apply(); }
  }
  update(dt) {
    const k = 1 - Math.exp(-dt * 12);
    this.x += (this.tx - this.x) * k;
    this.y += (this.ty - this.y) * k;
    this.dist += (this.tdist - this.dist) * k;
    this.yaw += (this.tyaw - this.yaw) * k;
    // follow terrain slowly so cliffs do not bounce the view
    this.groundY += (Math.min(this.heightAt(this.x, this.y), 1.5) - this.groundY) * (1 - Math.exp(-dt * 3));
    this.apply();
  }
  apply() {
    const cp = Math.cos(this.pitch) * this.dist;
    this.camera.position.set(
      this.x + Math.sin(this.yaw) * cp,
      this.groundY + Math.sin(this.pitch) * this.dist,
      this.y + Math.cos(this.yaw) * cp,
    );
    this.camera.lookAt(this.x, this.groundY, this.y);
    this.camera.updateMatrixWorld();
  }
  /** client pixels -> {x, y, h} in tile coords, or null */
  screenToGround(px, py) {
    const r = this.dom?.getBoundingClientRect?.() || { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    const o = this.camera.position;
    const d = this._ray.set(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1, 0.5)
      .unproject(this.camera).sub(o).normalize();
    if (d.y >= -0.01) return null;
    let t = Math.max(0, (8 - o.y) / d.y);
    const end = (-4 - o.y) / d.y;
    let prev = t;
    for (; t <= end; t += 0.4) {
      if (o.y + d.y * t <= this.heightAt(o.x + d.x * t, o.z + d.z * t)) break;
      prev = t;
    }
    let lo = prev, hi = Math.min(t, end);
    for (let i = 0; i < 12; i++) {
      const m = (lo + hi) / 2;
      if (o.y + d.y * m <= this.heightAt(o.x + d.x * m, o.z + d.z * m)) hi = m; else lo = m;
    }
    const x = o.x + d.x * hi, z = o.z + d.z * hi;
    return { x, y: z, h: o.y + d.y * hi };
  }
}
export const createCameraRig = (camera, opts) => new CameraRig(camera, opts);
