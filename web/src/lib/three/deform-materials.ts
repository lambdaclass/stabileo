import * as THREE from 'three';
import { bondsPerVertex } from './masonry-finish';
import { STATION_INTERVALS } from './member-stations';
import { SHELL_SHAPE_OPACITY } from './result-colors';
import { COLORS } from './selection-helpers';

/** The scale of a deformed shape: every material of it reads this one object. */
export interface DeformScale { value: number }

export const ROWS_PER_LINE = 64;
export const HEAD_TEXELS = 7;
export const ROW_TEXELS = HEAD_TEXELS + 2 * (STATION_INTERVALS + 1);

const MEMBER_GLSL = /* glsl */ `
  uniform highp sampler2D uMembers;
  uniform float uDeformScale;
  attribute float aMember;
  varying vec3 vMemberColor;
  vec4 memberTexel(int k) {
    int m = int(aMember + 0.5);
    return texelFetch(uMembers, ivec2((m % ${ROWS_PER_LINE}) * ${ROW_TEXELS} + k, m / ${ROWS_PER_LINE}), 0);
  }
  void deformMember(out vec3 p, inout vec3 n) {
    vec4 head = memberTexel(0);
    vec3 ex = memberTexel(1).xyz, ey = memberTexel(2).xyz, ez = memberTexel(3).xyz;
    float xi = clamp(position.z, 0.0, 1.0);
    float at = xi * ${STATION_INTERVALS}.0;
    int i = int(min(floor(at), ${STATION_INTERVALS - 1}.0));
    float f = at - float(i);
    vec4 u = mix(memberTexel(${HEAD_TEXELS} + i), memberTexel(${HEAD_TEXELS} + i + 1), f);
    vec3 slope = mix(memberTexel(${HEAD_TEXELS + STATION_INTERVALS + 1} + i), memberTexel(${HEAD_TEXELS + STATION_INTERVALS + 2} + i), f).xyz;
    vec3 t = normalize(ex + uDeformScale * slope);
    vec3 v = cross(ex, t);
    float c = dot(ex, t);
    float k = 1.0 / max(1.0 + c, 1e-3);
    float a = uDeformScale * u.w, ca = cos(a), sa = sin(a);
    vec3 r = ey * position.x + ez * position.y + mix(memberTexel(4).xyz, memberTexel(5).xyz, xi);
    r = r * ca + cross(ex, r) * sa + ex * dot(ex, r) * (1.0 - ca);
    r = r * c + cross(v, r) + v * dot(v, r) * k;
    vec3 span = vec3(memberTexel(1).w, memberTexel(2).w, memberTexel(3).w);
    p = head.xyz + span * xi + uDeformScale * u.xyz + r + t * (position.z - xi) * head.w;
    n = ey * n.x + ez * n.y + ex * n.z;
    n = n * ca + cross(ex, n) * sa + ex * dot(ex, n) * (1.0 - ca);
    n = n * c + cross(v, n) + v * dot(v, n) * k;
  }
`;

const SHELL_GLSL = /* glsl */ `
  uniform float uDeformScale;
  attribute vec3 aDisp;
  attribute vec4 aDirector;
  attribute vec3 aTilt;
  void deformShell(out vec3 p, inout vec3 n) {
    vec3 d = normalize(aDirector.xyz + uDeformScale * aTilt);
    p = position - aDirector.xyz * aDirector.w + uDeformScale * aDisp + d * aDirector.w;
    float across = dot(n, aDirector.xyz);
    vec3 along = n - aDirector.xyz * across;
    n = d * across + along - d * dot(along, d);
  }
`;

function patch(mat: THREE.Material, kind: 'member' | 'shell', scale: DeformScale, members?: THREE.DataTexture): void {
  const call = kind === 'member' ? 'deformMember' : 'deformShell';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDeformScale = scale;
    if (members) shader.uniforms.uMembers = { value: members };
    const lit = mat instanceof THREE.MeshStandardMaterial;
    let source = shader.vertexShader;
    if (lit) source = source.replace('#include <beginnormal_vertex>', `vec3 objectNormal = normal; vec3 transformed; ${call}(transformed, objectNormal);`);
    source = source.replace('#include <begin_vertex>', `${lit ? '' : `vec3 transformed; vec3 unlit = vec3(0.0, 0.0, 1.0); ${call}(transformed, unlit);`}
      ${kind === 'member' ? 'vMemberColor = memberTexel(6).xyz;' : ''}`);
    shader.vertexShader = (kind === 'member' ? MEMBER_GLSL : SHELL_GLSL) + source;
    if (kind === 'shell' && lit) bondsPerVertex(shader);
    if (kind === 'member' && lit) {
      shader.fragmentShader = 'varying vec3 vMemberColor;\n' + shader.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= vMemberColor;');
    }
  };
  mat.customProgramCacheKey = () => `deform-${kind}-${mat.type}`;
}

export function memberMaterials(scale: DeformScale, members: THREE.DataTexture): { face: THREE.MeshStandardMaterial; edge: THREE.LineBasicMaterial } {
  const face = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.3, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const edge = new THREE.LineBasicMaterial({ color: COLORS.solidEdge, transparent: true, opacity: 0.55 });
  patch(face, 'member', scale, members);
  patch(edge, 'member', scale, members);
  return { face, edge };
}

export function shellMaterials(scale: DeformScale, look: 'solid' | 'surface', edgeColor: number): { face: THREE.MeshStandardMaterial; edge: THREE.LineBasicMaterial } {
  const solid = look === 'solid';
  const face = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.7, metalness: 0.05, side: THREE.DoubleSide,
    transparent: !solid, opacity: solid ? 1 : 0.45, depthWrite: solid,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
  const edge = new THREE.LineBasicMaterial({ color: edgeColor, transparent: true, opacity: solid ? 0.22 : SHELL_SHAPE_OPACITY });
  patch(face, 'shell', scale);
  patch(edge, 'shell', scale);
  return { face, edge };
}
