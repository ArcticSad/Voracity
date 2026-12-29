// Shared creature/organ shader: vertex animation, team tint, per-vertex roughness/glow, hurt flash, dissolve.
import * as THREE from 'three';

const PARS = /* glsl */`
attribute vec4 aAnim;
attribute vec2 aSurf;
uniform float uTime;
uniform vec4 uGait; // stride, lift, lunge, flap
attribute vec4 iState; // walkPhase, moving, attack, hurt
attribute vec3 iTeam;
attribute float iFx; // units: death 0..1, organs: damage 0..1
`;

// unit animation; organ animation is selected with the ORGAN define
const MOVE = /* glsl */`
vec3 transformed = vec3(position);
#ifdef ORGAN
{
  float rate = 1.7 + iState.y * 3.6;
  float beat = sin(uTime * rate + iState.x + aAnim.x);
  beat = beat * beat * beat;
  transformed += normal * aAnim.z * beat * (0.022 + iState.y * 0.018);
  transformed.x += sin(uTime * 1.4 + aAnim.x + iState.x) * aAnim.y * 0.5 * min(1.0, position.y);
  transformed.z += cos(uTime * 1.1 + aAnim.x * 2.0 + iState.x) * aAnim.y * 0.5 * min(1.0, position.y);
}
#else
{
  float ph = iState.x * 6.2831853 + aAnim.x;
  float walk = max(aAnim.y, 0.0), strike = max(-aAnim.y, 0.0);
  float mv = iState.y, atk = iState.z;
  float lunge = sin(clamp(atk, 0.0, 1.0) * 3.14159);
  if (uGait.w > 0.0) {
    float f = sin(uTime * 8.0 + iState.x + aAnim.x * 0.0 - abs(position.z) * 2.2);
    transformed.y += f * walk * walk * uGait.w;
    transformed.y += sin(uTime * 2.6 + iState.x) * 0.06;
  } else {
    transformed.x += sin(ph) * walk * mv * uGait.x;
    transformed.y += max(0.0, cos(ph)) * walk * walk * mv * uGait.y;
    // limbs flagged as sway (mindreaver tendrils, fauna) drift while idle
    transformed.z += sin(uTime * 2.1 + aAnim.x + position.x * 3.0) * walk * walk * (1.0 - mv) * 0.025;
  }
  float breathe = sin(uTime * 2.3 + iState.x * 1.7 + aAnim.x);
  transformed.y += aAnim.z * (breathe * 0.012 + abs(sin(ph)) * mv * uGait.y * 0.35);
  transformed.x += (aAnim.z * 0.6 + walk * 0.1) * lunge * uGait.z;
  transformed.x += strike * (lunge * uGait.z * 2.4 - (1.0 - lunge) * atk * uGait.z);
  transformed.y -= strike * strike * lunge * uGait.z * 1.3;
  transformed.y += strike * sin(uTime * 2.0 + iState.x + position.z * 4.0) * 0.012;
  if (iFx > 0.0) {
    transformed.y *= 1.0 - iFx * 0.85;
    transformed.xz *= 1.0 + iFx * 0.35;
  }
}
#endif
`;

export function createCreatureMaterial({ organ = false, gait = [0.12, 0.09, 0.14, 0], time, fog } = {}) {
  const uTime = time || { value: 0 };
  const uGait = { value: new THREE.Vector4(...gait) };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.02, envMapIntensity: 0.6 });
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  if (organ) { material.defines = { ...material.defines, ORGAN: '' }; depth.defines = { ORGAN: '' }; }
  const vert = sh => {
    sh.uniforms.uTime = uTime;
    sh.uniforms.uGait = uGait;
    sh.vertexShader = PARS + 'varying vec4 vFx;\nvarying vec3 vTint;\nvarying vec2 vSurf;\nvarying float vMask;\nvarying vec3 vObj;\n'
      + sh.vertexShader.replace('#include <begin_vertex>', MOVE + 'vFx = vec4(iFx, iState.w, iState.z, iState.x); vTint = iTeam; vSurf = aSurf; vMask = aAnim.w; vObj = position;');
  };
  material.onBeforeCompile = sh => {
    vert(sh);
    sh.fragmentShader = 'varying vec4 vFx;\nvarying vec3 vTint;\nvarying vec2 vSurf;\nvarying float vMask;\nvarying vec3 vObj;\nuniform float uTime;\n'
      + 'float fxHash(vec3 p){ return fract(sin(dot(floor(p), vec3(12.9898,78.233,37.719))) * 43758.5453); }\n'
      + sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
        float lum = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
        diffuseColor.rgb = mix(diffuseColor.rgb, vTint * (0.16 + lum * 3.2), vMask * 0.85);
        // fine leathery grain
        diffuseColor.rgb *= 0.86 + 0.28 * fxHash(vObj * 46.0);
        #ifdef ORGAN
          diffuseColor.rgb *= 1.0 - vFx.x * (0.3 + 0.5 * step(0.62, fxHash(vObj * 9.0)));
        #else
          if (vFx.x > 0.0) {
            if (fxHash(vObj * 28.0) < vFx.x * 1.15 - 0.15) discard;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.015, 0.012), min(1.0, vFx.x * 1.8));
          }
        #endif`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vSurf.x, 0.08, 1.0);')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vSurf.y * (0.75 + 0.25 * sin(uTime * 3.0 + vFx.w * 7.0 + vObj.y * 5.0));
        totalEmissiveRadiance += vec3(0.9, 0.35, 0.25) * vFx.y * 0.65;
        float rim = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.0);
        totalEmissiveRadiance += (vTint * 0.16 + vec3(0.05, 0.04, 0.035)) * rim * (1.0 - vFx.x);`);
    fog?.(sh);
  };
  depth.onBeforeCompile = sh => {
    vert(sh);
    // depth shader has no normal attribute declared path issues: `normal` is a built-in attribute
    sh.fragmentShader = sh.fragmentShader;
  };
  material.customProgramCacheKey = () => (organ ? 'organ' : 'unit') + (fog ? 'f' : '');
  depth.customProgramCacheKey = () => (organ ? 'organD' : 'unitD');
  return { material, depth, uTime };
}

/** add the per-instance attributes the creature shader expects */
export function instanced(geometry, material, depth, capacity) {
  const g = geometry.clone();
  const mk = size => new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iState', mk(4));
  g.setAttribute('iTeam', mk(3));
  g.setAttribute('iFx', mk(1));
  const mesh = new THREE.InstancedMesh(g, material, capacity);
  mesh.customDepthMaterial = depth;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  return mesh;
}

export function flush(mesh, n) {
  mesh.count = n;
  mesh.visible = n > 0;
  if (!n) return;
  mesh.instanceMatrix.needsUpdate = true;
  for (const k of ['iState', 'iTeam', 'iFx']) mesh.geometry.attributes[k].needsUpdate = true;
}
