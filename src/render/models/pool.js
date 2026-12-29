// Growable instanced pool plus selection rings / hp bars shared by the two views.
import * as THREE from 'three';
import { instanced, flush } from './material.js';
import { STRAINS } from '../../config/strains.js';

const NEUTRAL = new THREE.Color('#a08858');

export function teamColors(world) {
  return [0, 1, 2].map(t => {
    const strain = world.teams?.[t]?.strain;
    const hex = strain?.color || STRAINS[strain]?.color;
    return t === 2 ? NEUTRAL : new THREE.Color(hex || (t ? '#7c9a2e' : '#c23b2e'));
  });
}

export class Pool {
  constructor(scene, geometry, material, depth, capacity = 16, silhouette = null) {
    Object.assign(this, { scene, geometry, material, depth, silhouette, shade: null, n: 0 });
    this.lod = 0;
    this.ranges = geometry.userData.ranges || null; // [[start, count] hi, [start, count] lo]
    scene.add(this.mesh = this.make(capacity));
    this.shadow();
  }
  /** second draw of the same instances for the see-through shape */
  shadow() {
    if (!this.silhouette) return;
    if (this.shade) this.scene.remove(this.shade);
    const s = this.shade = new THREE.InstancedMesh(this.mesh.geometry, this.silhouette, this.capacity);
    s.instanceMatrix = this.mesh.instanceMatrix;
    s.frustumCulled = false; s.renderOrder = 1; s.count = 0; s.visible = false;
    this.scene.add(s);
  }
  make(capacity) {
    const mesh = instanced(this.geometry, this.material, this.depth, capacity);
    if (this.material.userData.ghost) mesh.castShadow = false;
    mesh.renderOrder = 2;
    const ranges = this.ranges;
    if (ranges) {
      // shadows always use the light mesh; the colour pass follows the zoom level
      mesh.geometry.setDrawRange(...ranges[this.lod]);
      mesh.onBeforeShadow = () => mesh.geometry.setDrawRange(...ranges[1]);
      mesh.onAfterShadow = () => mesh.geometry.setDrawRange(...ranges[this.lod]);
    }
    return mesh;
  }
  setLod(level) {
    if (!this.ranges || level === this.lod) return;
    this.lod = level;
    this.mesh.geometry.setDrawRange(...this.ranges[level]);
  }
  get capacity() { return this.mesh.instanceMatrix.count; }
  grow() {
    const old = this.mesh;
    const mesh = this.make(this.capacity * 2);
    mesh.instanceMatrix.array.set(old.instanceMatrix.array);
    for (const k of ['iState', 'iTeam', 'iFx', 'iPose']) mesh.geometry.attributes[k].array.set(old.geometry.attributes[k].array);
    this.scene.remove(old);
    old.geometry.dispose(); old.dispose();
    this.scene.add(this.mesh = mesh);
    this.shadow();
  }
  begin() { this.n = 0; }
  push(matrix, color, a, b, c, d, fx, p = 0, q = 0, r = 0, t = 0) {
    if (this.n >= this.capacity) this.grow();
    const i = this.n++, at = this.mesh.geometry.attributes;
    this.mesh.setMatrixAt(i, matrix);
    at.iState.setXYZW(i, a, b, c, d);
    at.iTeam.setXYZ(i, color.r, color.g, color.b);
    at.iFx.array[i] = fx;
    at.iPose.setXYZW(i, p, q, r, t);
    return i;
  }
  end() {
    flush(this.mesh, this.n);
    if (this.shade) { this.shade.count = this.n; this.shade.visible = this.n > 0; }
  }
  dispose() {
    this.scene.remove(this.mesh);
    if (this.shade) this.scene.remove(this.shade);
    this.mesh.geometry.dispose(); this.mesh.dispose();
  }
}

const frustum = new THREE.Frustum(), viewProj = new THREE.Matrix4(), ball = new THREE.Sphere();
/** per-instance culling and zoom level for the views; with no camera (dev pages) everything is visible and near */
export const cull = {
  camera: null,
  dist: 30,
  begin(camera, groundY = 0) {
    this.camera = camera || null;
    if (!camera) { this.dist = 30; return; }
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // distance along the view ray to the ground
    this.dist = (camera.position.y - groundY) / Math.max(0.2, camera.matrixWorld.elements[9]);
  },
  sees(x, y, z, r) {
    if (!this.camera) return true;
    ball.center.set(x, y, z); ball.radius = r;
    return frustum.intersectsSphere(ball);
  },
};

/** flat selection rings and camera-facing health bars */
export function createOverlay(scene, capacity = 1200, ringInner = 0.92) {
  const ringGeo = new THREE.RingGeometry(ringInner, 1, 48).rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
  const rings = new THREE.InstancedMesh(ringGeo, ringMat, capacity);
  rings.frustumCulled = false; rings.renderOrder = 4; rings.count = 0;
  rings.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);

  // a soft dark stain tinted with the team colour; own rim is whole, rival rim is broken into claws
  const discMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: `attribute float iFlag; varying vec2 vUv; varying vec3 vC; varying float vFlag; void main(){ vUv = uv * 2.0 - 1.0; vC = instanceColor; vFlag = iFlag;
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vC; varying float vFlag;
    void main(){ float r = length(vUv);
      float hostile = mod(vFlag, 2.0), sel = step(1.5, vFlag);
      float stain = (1.0 - smoothstep(0.35, 1.0, r)) * (0.5 + 0.1 * sel);
      float rim = smoothstep(0.76, 0.82, r) * (1.0 - smoothstep(0.88, 0.95, r));
      rim *= mix(1.0, smoothstep(-0.25, 0.1, cos(atan(vUv.y, vUv.x) * 4.0)), step(0.5, hostile));
      float ra = rim * mix(0.5, 0.75, sel);
      float a = stain + ra * (1.0 - stain);
      if (a < 0.015) discard;
      vec3 c = mix(vC * 0.11, vC * mix(0.55, 1.1, sel), ra / max(a, 0.001));
      gl_FragColor = vec4(c, a);
      #include <colorspace_fragment>
    }`,
  });
  const discGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const discs = new THREE.InstancedMesh(discGeo, discMat, capacity);
  discs.frustumCulled = false; discs.renderOrder = 2; discs.count = 0;
  discs.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  const flags = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
  discGeo.setAttribute('iFlag', flags);
  scene.add(discs);
  let nd = 0;

  const barGeo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
  const pos = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4); // xyz, width
  const info = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2); // fraction, hostile
  barGeo.setAttribute('iBar', pos);
  barGeo.setAttribute('iInfo', info);
  barGeo.instanceCount = 0;
  const barMat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `attribute vec4 iBar; attribute vec2 iInfo; varying vec2 vUv; varying vec2 vInfo;
      void main(){ vUv = uv; vInfo = iInfo; vec4 mv = modelViewMatrix * vec4(iBar.xyz, 1.0);
      mv.xy += position.xy * vec2(iBar.w, 0.09); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vUv; varying vec2 vInfo;
      void main(){ vec3 good = vInfo.y > 0.5 ? vec3(0.85,0.2,0.14) : vec3(0.55,0.78,0.22);
      vec3 c = vUv.x < vInfo.x ? mix(vec3(0.9,0.55,0.12), good, smoothstep(0.2,0.7,vInfo.x)) : vec3(0.06,0.03,0.03);
      if (vUv.y < 0.16 || vUv.y > 0.84) c *= 0.25; gl_FragColor = vec4(c, 0.92); }`,
  });
  const bars = new THREE.Mesh(barGeo, barMat);
  bars.frustumCulled = false; bars.renderOrder = 10;
  scene.add(rings, bars);
  const m = new THREE.Matrix4(), col = new THREE.Color(), dv = new THREE.Vector3();
  let nr = 0, nb = 0;
  return {
    begin() { nr = nb = nd = 0; },
    disc(x, y, z, r, color, tilt, flag = 0) {
      if (nd >= capacity) return;
      m.makeRotationFromQuaternion(tilt).scale(dv.set(r, 1, r)).setPosition(x, y + 0.04, z);
      discs.setMatrixAt(nd, m);
      flags.array[nd] = flag;
      discs.setColorAt(nd++, color);
    },
    ring(x, y, z, r, hostile) {
      if (nr >= capacity) return;
      m.makeScale(r, 1, r).setPosition(x, y + 0.06, z);
      rings.setMatrixAt(nr, m);
      rings.setColorAt(nr++, col.set(hostile ? 0xff5a40 : 0xd8ff8a));
    },
    bar(x, y, z, width, frac, hostile) {
      if (nb >= capacity) return;
      pos.setXYZW(nb, x, y, z, width);
      info.setXY(nb++, frac, hostile ? 1 : 0);
    },
    end() {
      discs.count = nd; discs.visible = nd > 0;
      discs.instanceMatrix.needsUpdate = discs.instanceColor.needsUpdate = flags.needsUpdate = true;
      rings.count = nr; rings.visible = nr > 0;
      rings.instanceMatrix.needsUpdate = rings.instanceColor.needsUpdate = true;
      barGeo.instanceCount = nb; bars.visible = nb > 0;
      pos.needsUpdate = info.needsUpdate = true;
    },
    dispose() {
      scene.remove(rings, bars, discs);
      discGeo.dispose(); discMat.dispose(); discs.dispose();
      ringGeo.dispose(); ringMat.dispose(); rings.dispose(); barGeo.dispose(); barMat.dispose();
    },
  };
}

// game.js does not put the selection on ctx, so fall back to its global handle
export const selectionOf = ctx => ctx.selection || ctx.game?.selection || globalThis.__game?.game?.selection || null;
