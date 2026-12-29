/**
 * The bond drawn on a masonry wall: courses and joints at their true size, worked out in the
 * shader from where each point of the wall stands, so that a wall meshed in many shells, or cut
 * by an opening, carries one bond from end to end. Where a joint is thinner than a pixel the
 * pattern gives way to its mean tone. A result painted on the wall is shown plain.
 */
import * as THREE from 'three';

export type MasonryFinish = 'brick' | 'block';

/** Unit and joint, m: length along the wall, height of the course, joint; the joint a little over its true width, to be seen from afar. */
export const BOND: Record<MasonryFinish, { length: number; course: number; joint: number }> = {
  brick: { length: 0.25, course: 0.1, joint: 0.018 },
  block: { length: 0.4, course: 0.2, joint: 0.018 },
};

/** How see-through a masonry wall is in the views that draw shells without their thickness. */
export const MASONRY_OPACITY = { wireframe: 0.34, solid: 0.6 } as const;

const VERTEX = `#include <project_vertex>
  vBondAt = (modelMatrix * vec4(transformed, 1.0)).xyz;`;

const FRAGMENT = `#include <color_fragment>
#if defined(BOND_OVER_COLOUR) || !defined(USE_COLOR)
  {
    vec3 bn = normalize(cross(dFdx(vBondAt), dFdy(vBondAt)));
    vec2 bt = vec2(-bn.y, bn.x);
    float bl = length(bt);
    bt = bl > 1e-4 ? bt / bl : vec2(1.0, 0.0);
    if (dot(bt, vec2(1.0, 0.0123)) < 0.0) bt = -bt;
    vec2 bp = vec2(dot(vBondAt.xy, bt), vBondAt.z);
    vec2 bw = fwidth(bp);
    vec2 bc = bp / bondUnit;
    bc.x += 0.5 * mod(floor(bc.y), 2.0);
    vec2 bf = fract(bc) * bondUnit, be = min(bf, bondUnit - bf);
    vec2 bm = smoothstep(vec2(0.5 * bondJoint) - bw, vec2(0.5 * bondJoint) + bw, be);
    float sharp = clamp(1.8 - 3.0 * max(bw.x / bondUnit.x, bw.y / bondUnit.y), 0.0, 1.0);
    float solidPart = mix((1.0 - bondJoint / bondUnit.x) * (1.0 - bondJoint / bondUnit.y), bm.x * bm.y, sharp);
    float tone = (fract(sin(dot(floor(bc), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.28 * sharp;
    vec3 mortar = bondClear ? diffuseColor.rgb : mix(diffuseColor.rgb, vec3(0.8, 0.75, 0.66), 0.85);
    vec3 bond = mix(mortar, diffuseColor.rgb * (1.0 + tone), solidPart);
    float upright = 1.0 - smoothstep(0.6, 0.8, abs(bn.z));
    diffuseColor.rgb = mix(diffuseColor.rgb, bond, upright);
    if (bondClear) diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + 1.6 * (1.0 - solidPart) * upright));
  }
#endif`;

export const finishOf = (m: THREE.Material): MasonryFinish | undefined => m.userData.masonry as MasonryFinish | undefined;

/** Draw a bond on a material; `overColour` when its colours are copied per vertex, as a batch's are, and not a result's. */
export function applyMasonry(m: THREE.MeshStandardMaterial, finish: MasonryFinish, overColour = false): THREE.MeshStandardMaterial {
  const bond = BOND[finish];
  m.userData.masonry = finish;
  if (overColour) m.defines = { ...m.defines, BOND_OVER_COLOUR: '' };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.bondUnit = { value: new THREE.Vector2(bond.length, bond.course) };
    shader.uniforms.bondJoint = { value: bond.joint };
    shader.uniforms.bondClear = { value: m.transparent };
    shader.vertexShader = `varying vec3 vBondAt;\n${shader.vertexShader.replace('#include <project_vertex>', VERTEX)}`;
    shader.fragmentShader = `varying vec3 vBondAt;\nuniform vec2 bondUnit;\nuniform float bondJoint;\nuniform bool bondClear;\n${shader.fragmentShader.replace('#include <color_fragment>', FRAGMENT)}`;
  };
  m.customProgramCacheKey = () => 'masonry-bond';
  return m;
}
