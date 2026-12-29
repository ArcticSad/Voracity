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
  constructor(scene, geometry, material, depth, capacity = 16) {
    Object.assign(this, { scene, geometry, material, depth, n: 0 });
    this.mesh = instanced(geometry, material, depth, capacity);
    scene.add(this.mesh);
  }
  get capacity() { return this.mesh.instanceMatrix.count; }
  grow() {
    const old = this.mesh;
    const mesh = instanced(this.geometry, this.material, this.depth, this.capacity * 2);
    mesh.instanceMatrix.array.set(old.instanceMatrix.array);
    for (const k of ['iState', 'iTeam', 'iFx']) mesh.geometry.attributes[k].array.set(old.geometry.attributes[k].array);
    this.scene.remove(old);
    old.geometry.dispose(); old.dispose();
    this.scene.add(this.mesh = mesh);
  }
  begin() { this.n = 0; }
  push(matrix, color, a, b, c, d, fx) {
    if (this.n >= this.capacity) this.grow();
    const i = this.n++, at = this.mesh.geometry.attributes;
    this.mesh.setMatrixAt(i, matrix);
    at.iState.setXYZW(i, a, b, c, d);
    at.iTeam.setXYZ(i, color.r, color.g, color.b);
    at.iFx.array[i] = fx;
  }
  end() { flush(this.mesh, this.n); }
  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose(); this.mesh.dispose();
  }
}

/** flat selection rings and camera-facing health bars */
export function createOverlay(scene, capacity = 1200) {
  const ringGeo = new THREE.RingGeometry(0.93, 1, 48).rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
  const rings = new THREE.InstancedMesh(ringGeo, ringMat, capacity);
  rings.frustumCulled = false; rings.renderOrder = 4; rings.count = 0;
  rings.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);

  const discMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: `varying vec2 vUv; varying vec3 vC; void main(){ vUv = uv * 2.0 - 1.0; vC = instanceColor;
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vC; void main(){ float r = length(vUv);
      float a = (1.0 - smoothstep(0.86, 1.0, r)) * (0.12 + 0.46 * smoothstep(0.6, 0.85, r));
      if (a < 0.01) discard; gl_FragColor = vec4(vC, a);
      #include <colorspace_fragment>
    }`,
  });
  const discGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const discs = new THREE.InstancedMesh(discGeo, discMat, capacity);
  discs.frustumCulled = false; discs.renderOrder = 2; discs.count = 0;
  discs.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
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
    disc(x, y, z, r, color, tilt) {
      if (nd >= capacity) return;
      m.makeRotationFromQuaternion(tilt).scale(dv.set(r, 1, r)).setPosition(x, y + 0.04, z);
      discs.setMatrixAt(nd, m);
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
      discs.instanceMatrix.needsUpdate = discs.instanceColor.needsUpdate = true;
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
