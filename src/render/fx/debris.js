// Instanced ballistic chunks: flesh lumps and chitin/bone shards.
import * as THREE from 'three';

function lump(seed, sx, sy, sz, detail) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + 0.38 * Math.sin(x * 3.1 + seed) * Math.sin(y * 4.3 + seed * 2) + 0.22 * Math.sin(z * 6.7 + x * 5 + seed);
    p.setXYZ(i, x * k * sx, y * k * sy, z * k * sz);
  }
  g.computeVertexNormals();
  return g;
}

export function createDebris(scene, heightAt, cap = 500) {
  const geos = [lump(1.3, 1, 0.8, 0.9, 1), lump(4.1, 1.7, 0.38, 0.55, 0)];
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.48, metalness: 0.05 });
  const meshes = geos.map(g => {
    const m = new THREE.InstancedMesh(g, mat, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.count = 0;
    scene.add(m);
    return m;
  });
  const items = [];
  const d = new THREE.Object3D(), col = new THREE.Color();

  return {
    spawn(o) {
      if (items.length >= cap) items.shift();
      items.push({
        shape: 0, size: 0.1, life: 6, age: 0, color: 0x7a2a22, bounce: 0.3, rest: false,
        rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6,
        wx: (Math.random() - 0.5) * 16, wy: (Math.random() - 0.5) * 16, wz: (Math.random() - 0.5) * 16, ...o,
      });
    },
    update(dt, visible, onBounce) {
      const c = [0, 0];
      for (let i = items.length - 1; i >= 0; i--) {
        const p = items[i];
        p.age += dt;
        if (p.age > p.life) { items.splice(i, 1); continue; }
        if (!p.rest) {
          p.vy -= 16 * dt;
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          p.rx += p.wx * dt; p.ry += p.wy * dt; p.rz += p.wz * dt;
          const g = heightAt(p.x, p.z) + p.size * 0.35;
          if (p.y < g && p.vy < 0) {
            p.y = g;
            if (p.vy < -3 && onBounce) onBounce(p);
            p.vy *= -p.bounce; p.vx *= 0.55; p.vz *= 0.55;
            p.wx *= 0.5; p.wy *= 0.5; p.wz *= 0.5;
            if (p.vy < 1) { p.rest = true; p.rx *= 0.15; p.rz *= 0.15; }
          } else if (p.trail && p.age < 0.9 && p.vy > -6) p.trail(p, dt);
        }
      }
      for (const p of items) {
        if (visible && !visible(p.x, p.z)) continue;
        const sink = Math.max(0, (p.age - (p.life - 1.2)) / 1.2);
        d.position.set(p.x, p.y - sink * p.size * 1.3, p.z);
        d.rotation.set(p.rx, p.ry, p.rz);
        d.scale.setScalar(p.size * (1 - sink * 0.6));
        d.updateMatrix();
        const m = meshes[p.shape], j = c[p.shape]++;
        m.setMatrixAt(j, d.matrix);
        m.setColorAt(j, col.setHex(p.color));
      }
      meshes.forEach((m, s) => { m.count = c[s]; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; });
    },
    get count() { return items.length; },
    dispose() { meshes.forEach(m => { scene.remove(m); m.dispose(); }); geos.forEach(g => g.dispose()); mat.dispose(); },
  };
}
