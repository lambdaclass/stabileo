// Three.js rendering of 3D force/moment diagrams
// Creates filled mesh polygons perpendicular to elements, showing diagram values
// in the local Y or Z direction depending on the diagram kind.

import * as THREE from 'three';
import type { Node, Element, Section } from '../store/model.svelte';
import type { ElementForces3D, EnvelopeDiagramData3D } from '../engine/types-3d';
import { computeLocalAxes3D } from '../engine/local-axes-3d';
import {
  computeDiagram3D,
  getDiagramLocalDirection,
  formatDiagramValue3D,
  type Diagram3DKind,
} from '../engine/diagrams-3d';
import { createTextSprite } from './selection-helpers';
import { structureNodes } from './node-scale';
import type { UnitSystem } from '../utils/units';
import { GLOBAL_Z } from '../geometry/coordinate-system';
import { t } from '../i18n';

// ─── Shared display-direction helper ────────────────────────────
// Centralised so that createDiagramGroup3D and createEnvelopeDiagramGroup3D
// always agree on how to orient diagram offsets for horizontal beams.

export interface DiagramDisplayDirection {
  perpVec: THREE.Vector3;  // unit vector for diagram offset (global coords)
  sign: number;            // +1 or −1 to apply to solver values before offset
}

/**
 * Compute the display perpendicular direction for a 3D diagram element.
 *
 * For horizontal beams (|ex.z| < 0.5) we project global Z onto the plane
 * perpendicular to `ex` so that diagrams always render "upward" in the
 * viewport regardless of the solver's internal local-axis convention.
 *
 * @param axes  Local axes from `computeLocalAxes3D`
 * @param perpDir  Whether the diagram lives in the local 'y' or 'z' plane
 */
export function computeDiagramDisplayDirection(
  axes: { ex: [number, number, number]; ey: [number, number, number]; ez: [number, number, number] },
  perpDir: 'y' | 'z',
  towardLocalAxes = false,
): DiagramDisplayDirection {
  const solverPerp = perpDir === 'y'
    ? new THREE.Vector3(axes.ey[0], axes.ey[1], axes.ey[2])
    : new THREE.Vector3(axes.ez[0], axes.ez[1], axes.ez[2]);

  // "Draw positive results toward local axes" (setting ON): a positive value
  // offsets along the member's local +y / +z axis directly (no structural-side
  // flip). OFF keeps the structural display convention below.
  if (towardLocalAxes) return { perpVec: solverPerp, sign: 1 };

  let perpVec: THREE.Vector3;
  let displayFlipped = false;
  const exVertical = Math.abs(axes.ex[2]);
  if (exVertical < 0.5) {
    // Horizontal beam: project global Z onto plane perpendicular to ex
    const exV = new THREE.Vector3(axes.ex[0], axes.ex[1], axes.ex[2]);
    const projZ = GLOBAL_Z.clone().sub(exV.clone().multiplyScalar(axes.ex[2]));
    const projLen = projZ.length();
    if (projLen > 0.01) {
      perpVec = projZ.divideScalar(projLen);
      displayFlipped = solverPerp.dot(perpVec) < 0;
    } else {
      perpVec = solverPerp;
    }
  } else {
    perpVec = solverPerp;
  }

  const baseSign = perpDir === 'z' ? -1 : 1;
  const sign = displayFlipped ? -baseSign : baseSign;

  return { perpVec, sign };
}

// Colors for different diagram types
const DIAGRAM_COLORS: Record<Diagram3DKind, { fill: number; line: number; text: string }> = {
  momentZ: { fill: 0x4169E1, line: 0x6495ED, text: '#6495ED' },   // Blue
  momentY: { fill: 0x20B2AA, line: 0x48D1CC, text: '#48D1CC' },   // Teal
  shearY:  { fill: 0x32CD32, line: 0x90EE90, text: '#90EE90' },   // Green
  shearZ:  { fill: 0x3CB371, line: 0x66CDAA, text: '#66CDAA' },   // Medium green
  axial:   { fill: 0xBA55D3, line: 0xDDA0DD, text: '#DDA0DD' },   // Purple
  torsion: { fill: 0xFF8C00, line: 0xFFA500, text: '#FFA500' },   // Orange
};

/**
 * Create a THREE.Group with 3D diagrams for all elements.
 * Each diagram is a filled polygon (triangle strip mesh) perpendicular to the element,
 * in the local Y or Z direction depending on the diagram kind.
 *
 * @param elements  - Map of element ID → Element
 * @param nodes     - Map of node ID → Node
 * @param elementForces - Array of ElementForces3D from the solver
 * @param kind      - Which diagram to draw
 * @param scaleMult - User diagram scale multiplier (default 1)
 * @param showValues - Whether to show value labels
 */
export function createDiagramGroup3D(
  elements: Map<number, Element>,
  nodes: Map<number, Node>,
  elementForces: ElementForces3D[],
  kind: Diagram3DKind,
  scaleMult: number = 1,
  showValues: boolean = true,
  leftHand: boolean = false,
  sections?: Map<number, Section>,
  towardLocalAxes: boolean = false,
  unitSystem: UnitSystem = 'SI',
): THREE.Group {
  const group = new THREE.Group();
  group.userData = { type: 'diagram3d', kind };

  const diagrams = new Map<number, ReturnType<typeof computeDiagram3D>>();
  let globalMax = 0;
  for (const ef of elementForces) {
    const diagram = computeDiagram3D(ef, kind);
    diagrams.set(ef.elementId, diagram);
    globalMax = Math.max(globalMax, Math.abs(diagram.maxValue), Math.abs(diagram.minValue));
  }
  if (import.meta.env.VITE_E2E === '1') group.userData.peak = globalMax;
  if (globalMax < 1e-10) return group;

  // Compute model bounding box for scale reference
  let modelSize = 1;
  const box = new THREE.Box3();
  for (const node of structureNodes(nodes, elements.values())) {
    box.expandByPoint(new THREE.Vector3(node.x, node.y, node.z ?? 0));
  }
  const size = box.getSize(new THREE.Vector3());
  modelSize = Math.max(size.x, size.y, size.z, 1);
  // Vertices are float32: they are held from the model's centre, which the group carries in
  // doubles, so a model far from the origin is drawn as finely as one at it.
  const origin = box.getCenter(new THREE.Vector3());
  group.position.copy(origin);

  // Target diagram height: ~8% of model size, scaled by user multiplier
  const targetHeight = modelSize * 0.08 * scaleMult;
  const scale = targetHeight / globalMax;

  const colors = DIAGRAM_COLORS[kind];
  const perpDir = getDiagramLocalDirection(kind);
  const style = diagramStyle(colors, 0.35, modelSize * 0.008);

  // Build forces lookup
  const forcesMap = new Map<number, ElementForces3D>();
  for (const ef of elementForces) {
    forcesMap.set(ef.elementId, ef);
  }

  for (const [elemId, elem] of elements) {
    const ef = forcesMap.get(elemId);
    if (!ef) continue;

    const nI = nodes.get(elem.nodeI);
    const nJ = nodes.get(elem.nodeJ);
    if (!nI || !nJ) continue;

    // Compute local axes
    const solverNodeI = { id: elem.nodeI, x: nI.x, y: nI.y, z: nI.z ?? 0 };
    const solverNodeJ = { id: elem.nodeJ, x: nJ.x, y: nJ.y, z: nJ.z ?? 0 };

    // Pass element orientation (localY + effective rollAngle = β + θ) to match solver axes
    const localY = (elem.localYx !== undefined && elem.localYy !== undefined && elem.localYz !== undefined)
      ? { x: elem.localYx, y: elem.localYy, z: elem.localYz } : undefined;
    const secRot = sections?.get(elem.sectionId)?.rotation ?? 0;
    const effectiveRoll = (elem.rollAngle ?? 0) + secRot;

    let axes;
    try {
      axes = computeLocalAxes3D(solverNodeI, solverNodeJ, localY, effectiveRoll || undefined, leftHand);
    } catch {
      continue; // zero-length element
    }

    const diagram = diagrams.get(elemId)!;

    const { perpVec, sign } = computeDiagramDisplayDirection(axes, perpDir, towardLocalAxes);

    // Build mesh: triangle strip between baseline and diagram curve
    const positions: number[] = [];
    const indices: number[] = [];

    const baselinePoints: THREE.Vector3[] = [];
    const diagramPoints: THREE.Vector3[] = [];

    for (const pt of diagram.points) {
      const t = pt.t;

      // Baseline point (on element axis)
      const bx = (nI.x - origin.x) + t * (nJ.x - nI.x);
      const by = (nI.y - origin.y) + t * (nJ.y - nI.y);
      const bz = ((nI.z ?? 0) - origin.z) + t * ((nJ.z ?? 0) - (nI.z ?? 0));

      const offset = sign * pt.value * scale;
      const dx = bx + perpVec.x * offset;
      const dy = by + perpVec.y * offset;
      const dz = bz + perpVec.z * offset;

      baselinePoints.push(new THREE.Vector3(bx, by, bz));
      diagramPoints.push(new THREE.Vector3(dx, dy, dz));

      // Add vertices: baseline then diagram point
      const idx = positions.length / 3;
      positions.push(bx, by, bz);      // baseline vertex
      positions.push(dx, dy, dz);      // diagram vertex

      // Create two triangles for the quad (if not the first point)
      if (idx >= 2) {
        // Previous baseline, previous diagram, current baseline
        indices.push(idx - 2, idx - 1, idx);
        // Previous diagram, current diagram, current baseline
        indices.push(idx - 1, idx + 1, idx);
      }
    }

    if (positions.length >= 6) {
      // Create filled mesh
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const mesh = new THREE.Mesh(geo, style.fill);
      // Store element info for raycaster tooltip
      mesh.userData = { type: 'diagram3dMesh', elementId: elemId, kind };
      group.add(mesh);

      // Create outline line (diagram curve)
      const lineGeo = new THREE.BufferGeometry().setFromPoints(diagramPoints);
      const line = new THREE.Line(lineGeo, style.line);
      line.userData = { type: 'diagram3dLine', elementId: elemId, kind };
      group.add(line);

      // Draw perpendicular lines at start and end connecting baseline to diagram
      closeBetween(style, baselinePoints[0], diagramPoints[0]);
      closeBetween(style, baselinePoints[baselinePoints.length - 1], diagramPoints[diagramPoints.length - 1]);

      // ── Max/min markers and labels ─────────────────────────────
      // Find indices of max and min values
      let maxIdx = 0;
      let minIdx = 0;
      let maxVal = -Infinity;
      let minVal = Infinity;
      for (let i = 0; i < diagram.points.length; i++) {
        if (diagram.points[i].value > maxVal) {
          maxVal = diagram.points[i].value;
          maxIdx = i;
        }
        if (diagram.points[i].value < minVal) {
          minVal = diagram.points[i].value;
          minIdx = i;
        }
      }

      const spriteScale = modelSize * 0.04;

      // Helper to add a marker sphere + label at a given index
      const addMarker = (idx: number, val: number) => {
        if (Math.abs(val) < globalMax * 0.05) return; // skip negligible
        const pos = diagramPoints[idx];
        // Sphere marker
        style.markers.push(pos.x, pos.y, pos.z);

        if (showValues) {
          const labelText = formatDiagramValue3D(val, kind, unitSystem);
          const sprite = createTextSprite(labelText, colors.text, 28);
          sprite.position.set(
            pos.x + perpVec.x * 0.15,
            pos.y + perpVec.y * 0.15,
            pos.z + perpVec.z * 0.15,
          );
          sprite.scale.set(spriteScale, spriteScale, 1);
          group.add(sprite);
        }
      };

      if (diagram.extrema === 'bounded') {
        const text = `${t('figures.diagramMagnitudeBound')} ${formatDiagramValue3D(Math.abs(diagram.maxAbsValue), kind, unitSystem).replace(/^[-−]/, '')}`;
        const sprite = createTextSprite(text, colors.text, 28);
        sprite.position.copy(baselinePoints[Math.floor(baselinePoints.length / 2)]!);
        sprite.scale.set(spriteScale, spriteScale, 1);
        group.add(sprite);
        continue;
      }

      // Always add max absolute value marker
      if (Math.abs(maxVal) >= Math.abs(minVal)) {
        addMarker(maxIdx, maxVal);
        // Also add min if it has opposite sign and is significant
        if (minVal < 0 && maxVal > 0 && Math.abs(minVal) > globalMax * 0.05) {
          addMarker(minIdx, minVal);
        }
      } else {
        addMarker(minIdx, minVal);
        // Also add max if it has opposite sign and is significant
        if (maxVal > 0 && minVal < 0 && Math.abs(maxVal) > globalMax * 0.05) {
          addMarker(maxIdx, maxVal);
        }
      }
    }
  }

  addShared(group, style);
  return group;
}

/**
 * What every member's diagram of one colour draws with: one set of materials for the group, and
 * the two things no pointer reads, gathered to be drawn once each (`addShared`): the closing
 * lines at the members' ends and the markers at their extremes.
 */
function diagramStyle(colors: { fill: number; line: number }, fillOpacity: number, markerRadius: number) {
  return {
    fill: new THREE.MeshBasicMaterial({ color: colors.fill, transparent: true, opacity: fillOpacity, side: THREE.DoubleSide, depthWrite: false }),
    line: new THREE.LineBasicMaterial({ color: colors.line, linewidth: 2 }),
    close: new THREE.LineBasicMaterial({ color: colors.line, linewidth: 1 }),
    markerMaterial: new THREE.MeshBasicMaterial({ color: colors.line, depthTest: false }),
    markerRadius,
    closing: [] as number[],
    markers: [] as number[],
  };
}

function closeBetween(style: ReturnType<typeof diagramStyle>, a: THREE.Vector3, b: THREE.Vector3): void {
  style.closing.push(a.x, a.y, a.z, b.x, b.y, b.z);
}

function addShared(group: THREE.Group, style: ReturnType<typeof diagramStyle>): void {
  if (style.closing.length > 0) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(style.closing, 3));
    const lines = new THREE.LineSegments(geometry, style.close);
    lines.userData = { type: 'diagram3dClosing' };
    group.add(lines);
  }
  const count = style.markers.length / 3;
  if (count > 0) {
    const markers = new THREE.InstancedMesh(new THREE.SphereGeometry(style.markerRadius, 12, 8), style.markerMaterial, count);
    // An instance matrix is float32 and the shader adds it to the sphere's vertices before the
    // view transform: the instances are placed from the first marker, which the mesh itself carries.
    const [ox, oy, oz] = [style.markers[0]!, style.markers[1]!, style.markers[2]!];
    markers.position.set(ox, oy, oz);
    const at = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      markers.setMatrixAt(i, at.makeTranslation(style.markers[3 * i]! - ox, style.markers[3 * i + 1]! - oy, style.markers[3 * i + 2]! - oz));
    }
    markers.instanceMatrix.needsUpdate = true;
    markers.renderOrder = 1;
    markers.userData = { type: 'diagram3dMarkers' };
    group.add(markers);
  }
}

// ─── Envelope colors: positive (blue) and negative (red) ─────────
const ENVELOPE_POS_COLOR = { fill: 0x4169E1, line: 0x6495ED, text: '#6495ED' };
const ENVELOPE_NEG_COLOR = { fill: 0xE15041, line: 0xED6456, text: '#ED6456' };

/**
 * Create a THREE.Group with dual envelope diagrams (Env+ and Env−) for 3D mode.
 * Shows max positive values in blue and max negative values in red simultaneously.
 */
export function createEnvelopeDiagramGroup3D(
  elements: Map<number, Element>,
  nodes: Map<number, Node>,
  envelopeData: EnvelopeDiagramData3D,
  kind: Diagram3DKind,
  scaleMult: number = 1,
  showValues: boolean = true,
  leftHand: boolean = false,
  sections?: Map<number, Section>,
  towardLocalAxes: boolean = false,
  unitSystem: UnitSystem = 'SI',
): THREE.Group {
  const group = new THREE.Group();
  group.userData = { type: 'diagram3dEnvelope', kind };

  const globalMax = envelopeData.globalMax;
  if (globalMax < 1e-10) return group;

  // Compute model bounding box for scale reference
  let modelSize = 1;
  const box = new THREE.Box3();
  for (const node of structureNodes(nodes, elements.values())) {
    box.expandByPoint(new THREE.Vector3(node.x, node.y, node.z ?? 0));
  }
  const size = box.getSize(new THREE.Vector3());
  modelSize = Math.max(size.x, size.y, size.z, 1);
  // Vertices are float32: they are held from the model's centre, which the group carries in
  // doubles, so a model far from the origin is drawn as finely as one at it.
  const origin = box.getCenter(new THREE.Vector3());
  group.position.copy(origin);

  const targetHeight = modelSize * 0.08 * scaleMult;
  const scale = targetHeight / globalMax;
  const perpDir = getDiagramLocalDirection(kind);
  const styles = {
    pos: diagramStyle(ENVELOPE_POS_COLOR, 0.25, modelSize * 0.008),
    neg: diagramStyle(ENVELOPE_NEG_COLOR, 0.25, modelSize * 0.008),
  };

  for (const envElem of envelopeData.elements) {
    const elem = elements.get(envElem.elementId);
    if (!elem) continue;

    const nI = nodes.get(elem.nodeI);
    const nJ = nodes.get(elem.nodeJ);
    if (!nI || !nJ) continue;

    // Compute local axes
    const solverNodeI = { id: elem.nodeI, x: nI.x, y: nI.y, z: nI.z ?? 0 };
    const solverNodeJ = { id: elem.nodeJ, x: nJ.x, y: nJ.y, z: nJ.z ?? 0 };

    const localY = (elem.localYx !== undefined && elem.localYy !== undefined && elem.localYz !== undefined)
      ? { x: elem.localYx, y: elem.localYy, z: elem.localYz } : undefined;
    const secRotE = sections?.get(elem.sectionId)?.rotation ?? 0;
    const effectiveRollE = (elem.rollAngle ?? 0) + secRotE;

    let axes;
    try {
      axes = computeLocalAxes3D(solverNodeI, solverNodeJ, localY, effectiveRollE || undefined, leftHand);
    } catch {
      continue;
    }

    const { perpVec, sign } = computeDiagramDisplayDirection(axes, perpDir, towardLocalAxes);

    // Draw both positive and negative envelope curves
    for (const curveType of ['pos', 'neg'] as const) {
      const values = curveType === 'pos' ? envElem.posValues : envElem.negValues;
      const colors = curveType === 'pos' ? ENVELOPE_POS_COLOR : ENVELOPE_NEG_COLOR;
      const style = styles[curveType];

      // Check if this curve has any significant values
      const maxAbs = Math.max(...values.map(Math.abs));
      if (maxAbs < globalMax * 0.001) continue;

      const positions: number[] = [];
      const indices: number[] = [];
      const baselinePoints: THREE.Vector3[] = [];
      const diagramPoints: THREE.Vector3[] = [];

      for (let j = 0; j < envElem.tPositions.length; j++) {
        const t = envElem.tPositions[j];
        const val = values[j];

        const bx = (nI.x - origin.x) + t * (nJ.x - nI.x);
        const by = (nI.y - origin.y) + t * (nJ.y - nI.y);
        const bz = ((nI.z ?? 0) - origin.z) + t * ((nJ.z ?? 0) - (nI.z ?? 0));

        const offset = sign * val * scale;
        const dx = bx + perpVec.x * offset;
        const dy = by + perpVec.y * offset;
        const dz = bz + perpVec.z * offset;

        baselinePoints.push(new THREE.Vector3(bx, by, bz));
        diagramPoints.push(new THREE.Vector3(dx, dy, dz));

        const idx = positions.length / 3;
        positions.push(bx, by, bz);
        positions.push(dx, dy, dz);

        if (idx >= 2) {
          indices.push(idx - 2, idx - 1, idx);
          indices.push(idx - 1, idx + 1, idx);
        }
      }

      if (positions.length >= 6) {
        // Filled mesh
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setIndex(indices);
        geo.computeVertexNormals();

        const mesh = new THREE.Mesh(geo, style.fill);
        mesh.userData = { type: 'diagram3dEnvelopeMesh', elementId: envElem.elementId, kind, curve: curveType };
        group.add(mesh);

        // Outline
        const lineGeo = new THREE.BufferGeometry().setFromPoints(diagramPoints);
        const line = new THREE.Line(lineGeo, style.line);
        line.userData = { type: 'diagram3dEnvelopeLine', elementId: envElem.elementId, kind, curve: curveType };
        group.add(line);

        // Start/end closing lines
        closeBetween(style, baselinePoints[0], diagramPoints[0]);
        closeBetween(style, baselinePoints[baselinePoints.length - 1], diagramPoints[diagramPoints.length - 1]);

        // Max value markers
        if (showValues) {
          let extremeIdx = 0;
          let extremeVal = values[0];
          for (let i = 1; i < values.length; i++) {
            if (Math.abs(values[i]) > Math.abs(extremeVal)) {
              extremeVal = values[i];
              extremeIdx = i;
            }
          }

          if (Math.abs(extremeVal) > globalMax * 0.05) {
            const spriteScale = modelSize * 0.04;
            const pos = diagramPoints[extremeIdx];

            style.markers.push(pos.x, pos.y, pos.z);

            const labelText = formatDiagramValue3D(extremeVal, kind, unitSystem);
            const sprite = createTextSprite(labelText, colors.text, 28);
            sprite.position.set(
              pos.x + perpVec.x * 0.15,
              pos.y + perpVec.y * 0.15,
              pos.z + perpVec.z * 0.15,
            );
            sprite.scale.set(spriteScale, spriteScale, 1);
            group.add(sprite);
          }
        }
      }
    }
  }

  addShared(group, styles.pos);
  addShared(group, styles.neg);
  return group;
}
