// Render loads on Canvas 2D
import { transverseSign } from '../engine/transverse-sign-2d';
import { planeFlipped, twoD } from '../axes/display';
import { TWO_D_NODAL_LOAD_LABELS } from '../geometry/coordinate-system';
import { createLabelCollector, type LabelCollector, type SegmentObstacle } from './label-layout';

import { canvasTheme } from './theme';
import { canvasUnitSystem, canvasLoadScale } from './canvas-units';
import { fixedQuantity } from '../utils/unit-format';
import { toDisplay, unitLabel } from '../utils/units';

/**
 * A temperature change as typed, signed, with no space before the degree sign.
 * A difference, so 20 °C reads 36 °F (never 68 °F, which is a temperature).
 */
function temperatureDeltaText(v: number): string {
  const us = canvasUnitSystem();
  const shown = Number(toDisplay(v, 'temperatureDelta', us).toFixed(2));
  return `${v > 0 ? '+' : ''}${shown === 0 ? 0 : shown}${unitLabel('temperatureDelta', us)}`;
}

export function planeComponentText(axis: 'x' | 'z' | 'rot', value: number, decimals: number, format = fixedQuantity): string {
  return format(twoD[axis](value), axis === 'rot' ? 'moment' : 'force', decimals, canvasUnitSystem());
}

interface DrawContext {
  ctx: CanvasRenderingContext2D;
  worldToScreen: (wx: number, wy: number) => { x: number; y: number };
  getNode: (id: number) => { x: number; y: number } | undefined;
  getElement: (id: number) => { nodeI: number; nodeJ: number } | undefined;
  /**
   * Every member, in screen coordinates, so labels can avoid landing on the
   * structure. Optional: a caller that does not supply them gets labels placed
   * against each other only, which is still better than against nothing.
   */
  memberSegments?: () => SegmentObstacle[];
  /**
   * Shared label collector, when the caller wants ONE layout pass for the whole
   * frame. Without it each renderer resolves its own labels, which is correct
   * within that renderer and blind to every other one.
   */
  labels?: LabelCollector;
}

interface DistLoadInfo {
  elementId: number;
  qI: number; // kN/m at node I (or at position a if partial)
  qJ: number; // kN/m at node J (or at position b if partial)
  angle?: number;     // degrees, rotation from base direction (default 0)
  isGlobal?: boolean; // false=local coords (default), true=global coords
  caseColor?: string;    // color for this load case
  caseName?: string;     // name prefix for labels (e.g. "D", "L")
  a?: number; // start position from node I (m). Default: 0
  b?: number; // end position from node I (m). Default: element length
}

interface PointLoadOnElemInfo {
  elementId: number;
  a: number; // distance from node I (m)
  p: number; // kN (perpendicular, local coords)
  px?: number; // kN (axial, local coords)
  my?: number; // kN·m (moment at position a)
  mz?: number; // kN·m (moment at position a)
  angle?: number;     // degrees, rotation from base direction (default 0)
  isGlobal?: boolean; // false=local coords (default), true=global coords
  caseColor?: string;    // color for this load case
  caseName?: string;     // name prefix for labels
}

/**
 * The axes a member load is given in, after its value: [Z] for global
 * vertical, [X] for global horizontal (Z turned ±90°), [Z 30°] for another
 * global direction, [⊥ 30°] for a direction turned from the perpendicular.
 * Nothing for the plain perpendicular, the default. The vertical axis is Z:
 * this used to say [Y], from when it was called that.
 */
export function axesLabel(isGlobal: boolean, angle: number): string {
  const a = ((angle % 360) + 360) % 360;
  if (isGlobal) {
    if (a === 0) return ` [${twoD.vertical}]`;
    if (a === 90 || a === 270) return ` [${twoD.horizontal}]`;
    return ` [${twoD.vertical} ${planeFlipped() ? -angle : angle}°]`;
  }
  return angle !== 0 ? ` [⊥ ${angle}°]` : '';
}

/**
 * Compute the world-space direction vector for a load with angle/isGlobal settings.
 * Returns the unit direction in which the force acts (world coords).
 * - Local angle=0: the drawn local +z (up for any non-vertical member, +X for a vertical one)
 * - Global angle=0: +Z global (vertical up) = screen (0, 1)
 * - With angle: rotate from base direction by angle degrees CCW
 */
export function computeLoadDirection(
  angle: number,
  isGlobal: boolean,
  cosTheta: number,
  sinTheta: number,
): { dx: number; dy: number } {
  const angleRad = angle * Math.PI / 180;

  if (isGlobal) {
    // Global: angle=0 → +Z global vertical-up = screen (0, 1); rotate CCW
    return {
      dx: Math.sin(angleRad),
      dy: Math.cos(angleRad),
    };
  } else {
    // Local: angle=0 → element-perpendicular (-sinθ, cosθ); rotate CCW in local frame
    // The drawn local z, which local loads are given in (transverse-sign-2d.ts).
    const zs = transverseSign(cosTheta, sinTheta);
    const localPerpDx = -sinTheta * zs;
    const localPerpDy = cosTheta * zs;
    const localAxialDx = cosTheta;
    const localAxialDy = sinTheta;
    // Rotated: cos(a) * perp + sin(a) * axial
    return {
      dx: Math.cos(angleRad) * localPerpDx + Math.sin(angleRad) * localAxialDx,
      dy: Math.cos(angleRad) * localPerpDy + Math.sin(angleRad) * localAxialDy,
    };
  }
}

function normalize(x: number, y: number): { x: number; y: number } {
  const len = Math.sqrt(x * x + y * y);
  return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: -1 };
}

/**
 * Draw distributed loads as arrows perpendicular to elements with an envelope line.
 */

/**
 * Reading order for load cases of equal magnitude.
 *
 * Equal values are the common case, not the exception — the same UDL on every
 * floor of a frame — and without a rule their order falls out of however the
 * model stored them, so the same building can list them differently after an
 * edit that changed nothing. Dead, live, wind, seismic is the order these are
 * written in every code and every hand calculation.
 *
 * Matched on the case's own name. A name outside the list sorts after all of
 * them rather than being guessed at: inventing a category for "Grúa" would be
 * worse than putting it last.
 */
const LOAD_CASE_ORDER = ['D', 'L', 'W', 'E'];

function loadCaseRank(caseName?: string): number {
  if (!caseName) return LOAD_CASE_ORDER.length;
  const i = LOAD_CASE_ORDER.indexOf(caseName.trim().charAt(0).toUpperCase());
  return i < 0 ? LOAD_CASE_ORDER.length : i;
}

/**
 * Where a distributed load runs on into the next member: the same case, two collinear members
 * meeting at a node, and the same force there. A load split at a node (or typed member by member, as a
 * pressure down a wall) is one load to the reader, so its value is written once at such a joint,
 * and not at all when the load also keeps its slope there.
 *
 * Returns the label ends to leave out (`index:i` / `index:j`) and the uniform loads whose value
 * an earlier one already gives (by index).
 */
export function continuousLoadJoints(
  loads: DistLoadInfo[],
  getElement: DrawContext['getElement'],
  getNode: DrawContext['getNode'],
): { hideEnd: Set<string>; hideMid: Set<number> } {
  const hideEnd = new Set<string>(), hideMid = new Set<number>();
  type V = { x: number; y: number };
  type Geo = { u: V; Fi: V; Fj: V; ni?: number; nj?: number; span: number; uniform: boolean };
  const geo: Array<Geo | null> = loads.map((l) => {
    const e = getElement(l.elementId);
    const a = e && getNode(e.nodeI), b = e && getNode(e.nodeJ);
    if (!e || !a || !b) return null;
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy);
    if (L < 1e-9) return null;
    const c = dx / L, sn = dy / L;
    const f = computeLoadDirection(l.angle ?? 0, l.isGlobal ?? false, c, sn);
    const a0 = l.a ?? 0, b0 = l.b ?? L;
    return {
      u: { x: c, y: sn },
      Fi: { x: f.dx * l.qI, y: f.dy * l.qI }, Fj: { x: f.dx * l.qJ, y: f.dy * l.qJ },
      ni: a0 / L < 0.01 ? e.nodeI : undefined, nj: b0 / L > 0.99 ? e.nodeJ : undefined,
      span: Math.max(b0 - a0, 1e-9), uniform: Math.abs(l.qI - l.qJ) < 1e-6,
    };
  });
  const close = (p: V, q: V, scale: number, tol: number) => Math.hypot(p.x - q.x, p.y - q.y) <= tol * Math.max(1, scale);
  for (let k = 0; k < loads.length; k++) {
    const A = geo[k]; if (!A) continue;
    for (let m = k + 1; m < loads.length; m++) {
      const B = geo[m]; if (!B) continue;
      if ((loads[k]!.caseName ?? '') !== (loads[m]!.caseName ?? '')) continue;
      // Two loads on one member do not run on into each other: they add up, and each keeps its
      // value (two equal UDLs of 10 are 20 acting, not one of 10).
      if (loads[k]!.elementId === loads[m]!.elementId) continue;
      if (Math.abs(A.u.x * B.u.y - A.u.y * B.u.x) > 1e-3) continue;
      const endsA = [['i', A.ni, A.Fi], ['j', A.nj, A.Fj]] as const;
      const endsB = [['i', B.ni, B.Fi], ['j', B.nj, B.Fj]] as const;
      for (const [ea, nA, FA] of endsA) {
        for (const [eb, nB, FB] of endsB) {
          if (nA === undefined || nA !== nB) continue;
          if (!close(FA, FB, Math.max(Math.hypot(FA.x, FA.y), Math.hypot(FB.x, FB.y)), 1e-3)) continue;
          if (A.uniform && B.uniform) { hideMid.add(m); continue; }
          hideEnd.add(`${m}:${eb}`);
          // The slope of each along A's direction: a load that goes on as one straight line
          // carries no value at the joint at all.
          const same = A.u.x * B.u.x + A.u.y * B.u.y > 0 ? 1 : -1;
          const gA = { x: (A.Fj.x - A.Fi.x) / A.span, y: (A.Fj.y - A.Fi.y) / A.span };
          const gB = { x: same * (B.Fj.x - B.Fi.x) / B.span, y: same * (B.Fj.y - B.Fi.y) / B.span };
          if (close(gA, gB, Math.max(Math.hypot(gA.x, gA.y), Math.hypot(gB.x, gB.y)), 1e-3)) hideEnd.add(`${k}:${ea}`);
        }
      }
    }
  }
  return { hideEnd, hideMid };
}

export function drawDistributedLoads(
  loads: DistLoadInfo[],
  dc: DrawContext,
): void {
  const { ctx } = dc;
  if (loads.length === 0) return;

  // Find max |q| for scaling
  let maxQ = 0;
  for (const l of loads) {
    maxQ = Math.max(maxQ, Math.abs(l.qI), Math.abs(l.qJ));
  }
  if (maxQ < 1e-10) return;

  const K = canvasLoadScale();
  const ARROW_MAX_PX = 22 * K; // max arrow length in screen px (shorter than point loads to visually distinguish)

  /*
   * Labels go to the frame's collector when there is one, so they are laid out
   * against every other label on screen and not only against each other. A
   * caller without one gets a private collector flushed at the end here, which
   * is the same behaviour scoped to this renderer.
   */
  /*
   * Label boxes below declare `width: 0` on purpose: the collector measures
   * the text against the real font at draw time. A declared width is a guess,
   * and a guess is wrong in both directions — too wide pushes a value clear of
   * something it never touched, too narrow lets it land on something it does.
   */
  const labels = dc.labels ?? createLabelCollector();
  const ownsFlush = !dc.labels;
  const joints = continuousLoadJoints(loads, dc.getElement, dc.getNode);

  for (const [index, load] of loads.entries()) {
    const elem = dc.getElement(load.elementId);
    if (!elem) continue;
    const nodeI = dc.getNode(elem.nodeI);
    const nodeJ = dc.getNode(elem.nodeJ);
    if (!nodeI || !nodeJ) continue;

    const dx = nodeJ.x - nodeI.x;
    const dy = nodeJ.y - nodeI.y;
    const length = Math.sqrt(dx * dx + dy * dy);
    if (length < 1e-10) continue;

    const cosTheta = dx / length;
    const sinTheta = dy / length;

    // Compute force direction in world coords based on angle/isGlobal
    const loadAngle = load.angle ?? 0;
    const loadIsGlobal = load.isGlobal ?? false;
    const forceDir = computeLoadDirection(loadAngle, loadIsGlobal, cosTheta, sinTheta);

    // Determine dominant direction (use the sign of the larger magnitude end)
    const dominantQ = Math.abs(load.qI) >= Math.abs(load.qJ) ? load.qI : load.qJ;
    // Arrow points in force direction when q > 0, opposite when q < 0
    const arrowDirX = dominantQ > 0 ? -forceDir.dx : forceDir.dx;
    const arrowDirY = dominantQ > 0 ? -forceDir.dy : forceDir.dy;

    // Partial load range (default: full element)
    const loadA = load.a ?? 0;
    const loadB = load.b ?? length;
    const tStart = loadA / length;
    const tEnd = loadB / length;

    // Number of arrows: ~1 every 30px over the load span
    const sI = dc.worldToScreen(nodeI.x, nodeI.y);
    const sJ = dc.worldToScreen(nodeJ.x, nodeJ.y);
    const elemScreenLen = Math.sqrt((sJ.x - sI.x) ** 2 + (sJ.y - sI.y) ** 2);
    const loadScreenLen = elemScreenLen * (tEnd - tStart);
    const nArrows = Math.max(3, Math.round(loadScreenLen / 30));

    const loadColor = load.caseColor ?? canvasTheme().accent;
    ctx.strokeStyle = loadColor;
    ctx.fillStyle = loadColor;
    ctx.lineWidth = 1.5;

    const arrowTips: { x: number; y: number }[] = [];

    for (let i = 0; i <= nArrows; i++) {
      const tLocal = i / nArrows; // 0..1 within the load span
      const qAtT = load.qI + (load.qJ - load.qI) * tLocal;
      const t = tStart + (tEnd - tStart) * tLocal; // position on element
      const wx = nodeI.x + t * dx;
      const wy = nodeI.y + t * dy;
      const base = dc.worldToScreen(wx, wy);

      // Arrow length proportional to q at this position
      const arrowLen = ARROW_MAX_PX * Math.abs(qAtT) / maxQ;

      // Skip drawing arrow if essentially zero
      if (arrowLen < 2) {
        arrowTips.push(base);
        continue;
      }

      const tipWorld = dc.worldToScreen(
        wx + arrowDirX * 0.01,
        wy + arrowDirY * 0.01,
      );
      const sPerpX = tipWorld.x - base.x;
      const sPerpY = tipWorld.y - base.y;
      const sPerpLen = Math.sqrt(sPerpX ** 2 + sPerpY ** 2);
      const snX = sPerpLen > 0 ? sPerpX / sPerpLen : 0;
      const snY = sPerpLen > 0 ? sPerpY / sPerpLen : -1;

      const fromX = base.x + snX * arrowLen;
      const fromY = base.y + snY * arrowLen;

      arrowTips.push({ x: fromX, y: fromY });
      /*
       * The arrows are an obstacle too. Without this a small load's label sits
       * correctly clear of ITS OWN short arrows — which is inside the taller
       * arrows of the larger load next to it.
       */
      labels.block({ x1: base.x, y1: base.y, x2: fromX, y2: fromY });

      ctx.beginPath();
      ctx.moveTo(fromX, fromY);
      ctx.lineTo(base.x, base.y);
      ctx.stroke();

      // Arrowhead — perpendicular to arrow direction
      const headLen = 6 * K;
      // Use a direction orthogonal to the arrow shaft for wings
      const wingX = -snY * K;
      const wingY = snX * K;

      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(base.x + snX * headLen + wingX * 3, base.y + snY * headLen + wingY * 3);
      ctx.lineTo(base.x + snX * headLen - wingX * 3, base.y + snY * headLen - wingY * 3);
      ctx.closePath();
      ctx.fill();
    }

    // Draw envelope line connecting arrow tips
    if (arrowTips.length > 1) {
      ctx.beginPath();
      ctx.moveTo(arrowTips[0].x, arrowTips[0].y);
      for (let i = 1; i < arrowTips.length; i++) {
        ctx.lineTo(arrowTips[i].x, arrowTips[i].y);
      }
      ctx.strokeStyle = loadColor;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Draw end-cap lines for partial loads (vertical bars at start/end of load span)
    const isPartial = tStart > 0.01 || tEnd < 0.99;
    if (isPartial && arrowTips.length > 0) {
      ctx.strokeStyle = loadColor;
      ctx.lineWidth = 1.5;
      // Start cap
      const startBase = dc.worldToScreen(nodeI.x + tStart * dx, nodeI.y + tStart * dy);
      ctx.beginPath();
      ctx.moveTo(startBase.x, startBase.y);
      ctx.lineTo(arrowTips[0].x, arrowTips[0].y);
      ctx.stroke();
      // End cap
      const endBase = dc.worldToScreen(nodeI.x + tEnd * dx, nodeI.y + tEnd * dy);
      ctx.beginPath();
      ctx.moveTo(endBase.x, endBase.y);
      ctx.lineTo(arrowTips[arrowTips.length - 1].x, arrowTips[arrowTips.length - 1].y);
      ctx.stroke();
    }

    // Value labels — positioned at load span, not element span
    const tMid = (tStart + tEnd) / 2;
    const maxArrowLen = ARROW_MAX_PX * Math.max(Math.abs(load.qI), Math.abs(load.qJ)) / maxQ;
    const isUniform = Math.abs(load.qI - load.qJ) < 1e-6;

    const labelColor = loadColor;
    const casePrefix = load.caseName ? `${load.caseName}: ` : '';
    const coordLabel = axesLabel(loadIsGlobal, loadAngle);

    /*
     * Labels are COLLECTED, not drawn.
     *
     * Two loads on one beam — a dead and a live, the ordinary case — put their
     * values at the same midpoint and wrote one over the other. They are laid
     * out together after the loop instead, by magnitude, so the larger keeps
     * the spot nearest its arrows and the smaller stacks above it.
     */
    if (isUniform && joints.hideMid.has(index)) {
      // The same value goes on from the member before: it is written there.
    } else if (isUniform) {
      const midScreen = dc.worldToScreen(nodeI.x + tMid * dx, nodeI.y + tMid * dy);
      const tipW = dc.worldToScreen(
        nodeI.x + tMid * dx + arrowDirX * 0.01,
        nodeI.y + tMid * dy + arrowDirY * 0.01,
      );
      const sn = normalize(tipW.x - midScreen.x, tipW.y - midScreen.y);
      /*
       * `fillText` measures from the BASELINE, so the glyphs sit above the
       * point given. A label placed below the arrows therefore needs the text
       * height added, or it is drawn back over the arrowheads it just cleared.
       */
      const baseline = sn.y > 0 ? 12 : 0;
      labels.add({
        text: `${casePrefix}${fixedQuantity(Math.abs(load.qI), 'distributedLoad', 1, canvasUnitSystem())}${coordLabel}`,
        colour: labelColor,
        font: '12px sans-serif',
        box: {
          x: midScreen.x + sn.x * (maxArrowLen + 12),
          y: midScreen.y + sn.y * (maxArrowLen + 12) + baseline,
          width: 0, height: 14,
          dirX: sn.x, dirY: sn.y,
          priority: Math.abs(load.qI),
          /*
           * Every uniform load on this member is one list, laid out as a block
           * with the largest on top. They are not independent annotations that
           * happen to be near each other — they are that beam's load table.
           */
          group: `udl-${load.elementId}`,
          rank: loadCaseRank(load.caseName),
        },
      });
    } else {
      for (const [t, q, end] of [[tStart, load.qI, 'i'], [tEnd, load.qJ, 'j']] as [number, number, string][]) {
        if (joints.hideEnd.has(`${index}:${end}`)) continue;
        const wx = nodeI.x + t * dx;
        const wy = nodeI.y + t * dy;
        const s = dc.worldToScreen(wx, wy);
        const tipW = dc.worldToScreen(wx + arrowDirX * 0.01, wy + arrowDirY * 0.01);
        const sn = normalize(tipW.x - s.x, tipW.y - s.y);
        const aLen = ARROW_MAX_PX * Math.abs(q) / maxQ;
        labels.add({
          text: `${casePrefix}${fixedQuantity(Math.abs(q), 'distributedLoad', 1, canvasUnitSystem())}${coordLabel}`,
          colour: labelColor,
          font: '11px sans-serif',
          box: {
            x: s.x + sn.x * (aLen + 10),
            y: s.y + sn.y * (aLen + 10) + (sn.y > 0 ? 11 : 0),
            width: 0, height: 13, dirX: sn.x, dirY: sn.y, priority: Math.abs(q),
            // Grouped per END of the member: two trapezoidal loads list their
            // start values together and their end values together, which is
            // where each pair actually competes for room.
            group: `udl-${load.elementId}-${end}`,
            rank: loadCaseRank(load.caseName),
          },
        });
      }
    }
  }

  if (ownsFlush) labels.flush(ctx, dc.memberSegments?.() ?? []);
}

/**
 * Draw a force arrow at a screen position.
 * snX, snY = normalized screen direction from tip to tail.
 */
function drawForceArrow(
  ctx: CanvasRenderingContext2D,
  baseX: number, baseY: number,
  snX: number, snY: number,
  arrowPx: number,
  color: string,
) {
  const fromX = baseX + snX * arrowPx;
  const fromY = baseY + snY * arrowPx;

  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;

  // Arrow line
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.lineTo(baseX, baseY);
  ctx.stroke();

  // Arrowhead
  const K = canvasLoadScale();
  const headLen = 8 * K;
  const wingX = -snY * K;
  const wingY = snX * K;
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.lineTo(baseX + snX * headLen + wingX * 4, baseY + snY * headLen + wingY * 4);
  ctx.lineTo(baseX + snX * headLen - wingX * 4, baseY + snY * headLen - wingY * 4);
  ctx.closePath();
  ctx.fill();

  return { fromX, fromY };
}


/**
 * Draw a moment symbol (curved arrow) at screen position.
 * Exported so drawNodalLoad can reuse the same visual style.
 *
 * Convention: mz > 0 → CCW visually (screen), mz < 0 → CW visually.
 * In canvas coords (y down), visual CCW = canvas CCW (angle decreasing).
 */
export function drawMomentSymbol(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number,
  mz: number,
  color: string,
  radius: number = 14,
  /** Factor on the arrowhead, with a load drawn larger (`canvasLoadScale`). */
  head: number = 1,
) {
  const R = radius;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;

  // 270° arc.
  // Canvas: ccw=false → angle increasing (CW on screen); ccw=true → angle decreasing (CCW on screen).
  // mz > 0 → visual CCW = canvas ccw=true: sweep -45° → 45° long way (270° CCW) ✓
  // mz < 0 → visual CW  = canvas ccw=false: sweep -135° → 135° (270° CW) ✓
  const startAngle = mz > 0 ? -Math.PI * 0.25 : -Math.PI * 0.75;
  const endAngle = mz > 0 ? Math.PI * 0.25 : Math.PI * 0.75;
  const ccw = mz > 0;
  ctx.beginPath();
  ctx.arc(cx, cy, R, startAngle, endAngle, ccw);
  ctx.stroke();

  // Arrowhead at end of arc — tip extends beyond arc end in travel direction
  const arcEndX = cx + R * Math.cos(endAngle);
  const arcEndY = cy + R * Math.sin(endAngle);
  // Tangent = velocity at arc end, in the direction the arc was being drawn.
  // ccw=true  (mz>0): angle decreasing → velocity = (sinθ, -cosθ)
  // ccw=false (mz<0): angle increasing → velocity = (-sinθ, cosθ)
  const tx = mz > 0 ? Math.sin(endAngle) : -Math.sin(endAngle);
  const ty = mz > 0 ? -Math.cos(endAngle) : Math.cos(endAngle);
  const headLen = 7 * head;
  const nx = -ty * head, ny = tx * head; // normal to tangent, as long as the head is wide
  // Tip of arrowhead is ahead of arc end; base sits on the arc end
  const pointX = arcEndX + tx * headLen;
  const pointY = arcEndY + ty * headLen;
  ctx.beginPath();
  ctx.moveTo(pointX, pointY);
  ctx.lineTo(arcEndX + nx * 3, arcEndY + ny * 3);
  ctx.lineTo(arcEndX - nx * 3, arcEndY - ny * 3);
  ctx.closePath();
  ctx.fill();
}

/**
 * Draw point loads on elements as single arrows positioned along the element.
 * Supports perpendicular (p), axial (px), and moment (mz) components.
 */
export function drawPointLoadsOnElements(
  loads: PointLoadOnElemInfo[],
  dc: DrawContext,
): void {
  const { ctx } = dc;
  if (loads.length === 0) return;

  const ARROW_PX = 40 * canvasLoadScale();

  const labels = dc.labels ?? createLabelCollector();
  const ownsFlush = !dc.labels;

  for (const load of loads) {
    const elem = dc.getElement(load.elementId);
    if (!elem) continue;
    const nodeI = dc.getNode(elem.nodeI);
    const nodeJ = dc.getNode(elem.nodeJ);
    if (!nodeI || !nodeJ) continue;

    const dx = nodeJ.x - nodeI.x;
    const dy = nodeJ.y - nodeI.y;
    const length = Math.sqrt(dx * dx + dy * dy);
    if (length < 1e-10) continue;

    const t = load.a / length;
    const wx = nodeI.x + t * dx;
    const wy = nodeI.y + t * dy;

    const cosTheta = dx / length;
    const sinTheta = dy / length;

    const loadAngle = load.angle ?? 0;
    const loadIsGlobal = load.isGlobal ?? false;

    const base = dc.worldToScreen(wx, wy);
    const ptColor = load.caseColor ?? canvasTheme().accent;
    const ptCasePrefix = load.caseName ? `${load.caseName}: ` : '';
    const coordLabel = axesLabel(loadIsGlobal, loadAngle);

    // 1) Draw perpendicular force (p)
    if (Math.abs(load.p) > 1e-10) {
      const forceDir = computeLoadDirection(loadAngle, loadIsGlobal, cosTheta, sinTheta);
      const arrowDirX = load.p > 0 ? -forceDir.dx : forceDir.dx;
      const arrowDirY = load.p > 0 ? -forceDir.dy : forceDir.dy;

      const tipWorld = dc.worldToScreen(wx + arrowDirX * 0.01, wy + arrowDirY * 0.01);
      const sPerpX = tipWorld.x - base.x;
      const sPerpY = tipWorld.y - base.y;
      const sPerpLen = Math.sqrt(sPerpX ** 2 + sPerpY ** 2);
      const snX = sPerpLen > 0 ? sPerpX / sPerpLen : 0;
      const snY = sPerpLen > 0 ? sPerpY / sPerpLen : -1;

      const { fromX, fromY } = drawForceArrow(ctx, base.x, base.y, snX, snY, ARROW_PX, ptColor);
      labels.block({ x1: base.x, y1: base.y, x2: fromX, y2: fromY });

      labels.add({
        text: `${ptCasePrefix}${fixedQuantity(Math.abs(load.p), 'force', 1, canvasUnitSystem())}${coordLabel}`,
        colour: ptColor,
        font: '12px sans-serif',
        box: {
          x: fromX + 5, y: fromY - 5,
          width: 0, height: 14,
          // Leftward by preference — a value to the right of the arrow is the
          // one that lands on the next column along. `both` so a member on the
          // left does not simply trade one collision for another.
          dirX: -1, dirY: 0, sweep: 'any', anchorX: 'left',
          priority: Math.abs(load.p),
        },
      });
    }

    // 2) Draw axial force (px)
    const px = load.px ?? 0;
    if (Math.abs(px) > 1e-10) {
      // Axial direction: along element axis (I→J)
      const axialDirX = px > 0 ? cosTheta : -cosTheta;
      const axialDirY = px > 0 ? sinTheta : -sinTheta;

      const tipWorld = dc.worldToScreen(wx + axialDirX * 0.01, wy + axialDirY * 0.01);
      const sAx = tipWorld.x - base.x;
      const sAy = tipWorld.y - base.y;
      const sALen = Math.sqrt(sAx ** 2 + sAy ** 2);
      // Arrow goes OPPOSITE to force direction (arrow points toward base = application point)
      const snX = sALen > 0 ? -sAx / sALen : 0;
      const snY = sALen > 0 ? -sAy / sALen : 0;

      const { fromX, fromY } = drawForceArrow(ctx, base.x, base.y, snX, snY, ARROW_PX, ptColor);
      labels.block({ x1: base.x, y1: base.y, x2: fromX, y2: fromY });

      const axLabel = loadIsGlobal ? TWO_D_NODAL_LOAD_LABELS.horizontal : 'Fi';
      labels.add({
        text: `${ptCasePrefix}${axLabel}=${fixedQuantity(Math.abs(px), 'force', 1, canvasUnitSystem())}`,
        colour: ptColor,
        font: '12px sans-serif',
        box: {
          x: fromX + 5,
          y: fromY - 5 + (Math.abs(load.p) > 1e-10 ? 14 : 0),
          width: 0, height: 14,
          dirX: -1, dirY: 0, sweep: 'any', anchorX: 'left',
          priority: Math.abs(px),
        },
      });
    }

    // 3) Draw moment (My in the Z-up 2D contract; keep mz as legacy alias)
    const my = load.my ?? load.mz ?? 0;
    if (Math.abs(my) > 1e-10) {
      drawMomentSymbol(ctx, base.x, base.y, my, ptColor, 14 * canvasLoadScale(), canvasLoadScale());

      const yOff = (Math.abs(load.p) > 1e-10 ? 14 : 0) + (Math.abs(px) > 1e-10 ? 14 : 0);
      labels.add({
        text: `${ptCasePrefix}${TWO_D_NODAL_LOAD_LABELS.moment}=${planeComponentText('rot', my, 1)}`,
        colour: ptColor,
        font: '12px sans-serif',
        box: {
          x: base.x + 18, y: base.y - 18 + yOff,
          width: 0, height: 14,
          dirX: -1, dirY: 0, sweep: 'any', anchorX: 'left',
          priority: Math.abs(my),
        },
      });
    }
  }

  if (ownsFlush) labels.flush(ctx, dc.memberSegments?.() ?? []);
}

interface ThermalLoadInfo {
  elementId: number;
  dtUniform: number; // °C uniform change (Basic calls it ΔTg)
  dtGradient: number; // °C bottom-face minus top-face change (Basic calls it ∇T)
  caseName?: string;     // name prefix for labels
}

/**
 * Draw thermal loads as +/- symbols along elements.
 *
 * ΔTg, the uniform change: + on both sides (lengthens) or − on both sides (shortens).
 * ∇T, the gradient: + on the warmer face, − on the other (the faces' difference bends the member).
 */
export function drawThermalLoads(
  loads: ThermalLoadInfo[],
  dc: DrawContext,
): void {
  const { ctx } = dc;
  if (loads.length === 0) return;

  const labels = dc.labels ?? createLabelCollector();
  const ownsFlush = !dc.labels;

  const OFFSET_PX = 14 * canvasLoadScale(); // offset from element axis
  const SYMBOL_SIZE = 5 * canvasLoadScale(); // half-size of + or - symbol
  const SYMBOL_SPACING_PX = 25; // screen px between symbols

  for (const load of loads) {
    const elem = dc.getElement(load.elementId);
    if (!elem) continue;
    const nodeI = dc.getNode(elem.nodeI);
    const nodeJ = dc.getNode(elem.nodeJ);
    if (!nodeI || !nodeJ) continue;

    const sI = dc.worldToScreen(nodeI.x, nodeI.y);
    const sJ = dc.worldToScreen(nodeJ.x, nodeJ.y);
    const sDx = sJ.x - sI.x;
    const sDy = sJ.y - sI.y;
    const sLen = Math.sqrt(sDx * sDx + sDy * sDy);
    if (sLen < 10) continue;

    // Unit tangent and perpendicular in screen coords
    const tx = sDx / sLen;
    const ty = sDy / sLen;
    const nx = -ty; // perpendicular (screen left side of element direction)
    const ny = tx;
    const nx0 = nx, ny0 = ny;

    const nSymbols = Math.max(2, Math.round(sLen / SYMBOL_SPACING_PX));

    ctx.lineWidth = 1.5;
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // The uniform change (ΔTg): the same sign on both sides
    if (Math.abs(load.dtUniform) > 0.01) {
      const sign = load.dtUniform > 0 ? '+' : '−';
      ctx.fillStyle = load.dtUniform > 0 ? '#e5482a' : '#4a8fd4';
      ctx.strokeStyle = ctx.fillStyle;

      for (let i = 0; i <= nSymbols; i++) {
        const t = i / nSymbols;
        const bx = sI.x + t * sDx;
        const by = sI.y + t * sDy;

        // Top side
        const topX = bx + nx * OFFSET_PX;
        const topY = by + ny * OFFSET_PX;
        drawSymbol(ctx, topX, topY, sign, SYMBOL_SIZE);

        // Bottom side
        const botX = bx - nx * OFFSET_PX;
        const botY = by - ny * OFFSET_PX;
        drawSymbol(ctx, botX, botY, sign, SYMBOL_SIZE);
      }

      // The two rows of symbols are strips a label must stay out of.
      for (const side of [1, -1]) {
        labels.block({
          x1: sI.x + nx * OFFSET_PX * side, y1: sI.y + ny * OFFSET_PX * side,
          x2: sJ.x + nx * OFFSET_PX * side, y2: sJ.y + ny * OFFSET_PX * side,
          pad: SYMBOL_SIZE + 2,
        });
      }

      /*
       * The value goes to the same layout pass as every other load, so a
       * thermal case on a member that also carries a UDL does not write over
       * it. The +4 restores the visual centring the old `textBaseline =
       * middle` gave, now that the layout measures from the baseline.
       */
      const thermPrefix = load.caseName ? `${load.caseName}: ` : '';
      labels.add({
        text: `${thermPrefix}ΔTg=${temperatureDeltaText(load.dtUniform)}`,
        colour: load.dtUniform > 0 ? '#e5482a' : '#4a8fd4',
        font: '11px sans-serif',
        box: {
          x: sI.x + 0.5 * sDx + nx * (OFFSET_PX + 14),
          y: sI.y + 0.5 * sDy + ny * (OFFSET_PX + 14) + 4,
          width: 0, height: 13,
          dirX: nx, dirY: ny, sweep: 'any',
          priority: Math.abs(load.dtUniform),
        },
      });
    }

    // The gradient (∇T): + on the warmer face, − on the other
    if (Math.abs(load.dtGradient) > 0.01) {
      /*
       * ∇T = ΔT(bottom) − ΔT(top), top the drawn local z: the hot side of a
       * positive gradient is −z. `n` is that side for a member whose drawn z
       * is the solver's; the others turn it over (transverse-sign-2d.ts).
       */
      const zs = transverseSign(nodeJ.x - nodeI.x, nodeJ.y - nodeI.y);
      const nx = zs * nx0, ny = zs * ny0;
      const topSign = load.dtGradient > 0 ? '+' : '−';
      const botSign = load.dtGradient > 0 ? '−' : '+';
      const topColor = load.dtGradient > 0 ? '#e5482a' : '#4a8fd4';
      const botColor = load.dtGradient > 0 ? '#4a8fd4' : '#e5482a';

      const gradOffset = Math.abs(load.dtUniform) > 0.01 ? OFFSET_PX + 12 : OFFSET_PX;

      for (let i = 0; i <= nSymbols; i++) {
        const t = i / nSymbols;
        const bx = sI.x + t * sDx;
        const by = sI.y + t * sDy;

        // Top side (+ for positive gradient)
        ctx.fillStyle = topColor;
        ctx.strokeStyle = topColor;
        const topX = bx + nx * gradOffset;
        const topY = by + ny * gradOffset;
        drawSymbol(ctx, topX, topY, topSign, SYMBOL_SIZE);

        // Bottom side (- for positive gradient)
        ctx.fillStyle = botColor;
        ctx.strokeStyle = botColor;
        const botX = bx - nx * gradOffset;
        const botY = by - ny * gradOffset;
        drawSymbol(ctx, botX, botY, botSign, SYMBOL_SIZE);
      }

      for (const side of [1, -1]) {
        labels.block({
          x1: sI.x + nx * gradOffset * side, y1: sI.y + ny * gradOffset * side,
          x2: sJ.x + nx * gradOffset * side, y2: sJ.y + ny * gradOffset * side,
          pad: SYMBOL_SIZE + 2,
        });
      }

      // Label
      const labelOffset = Math.abs(load.dtUniform) > 0.01 ? gradOffset + 14 : OFFSET_PX + 14;
      const gradPrefix = load.caseName ? `${load.caseName}: ` : '';
      labels.add({
        text: `${gradPrefix}∇T=${temperatureDeltaText(load.dtGradient)}`,
        colour: '#a88fd4',
        font: '11px sans-serif',
        box: {
          x: sI.x + 0.5 * sDx - nx * labelOffset,
          y: sI.y + 0.5 * sDy - ny * labelOffset + 4,
          width: 0, height: 13,
          dirX: -nx, dirY: -ny, sweep: 'any',
          priority: Math.abs(load.dtGradient),
        },
      });
    }
  }

  if (ownsFlush) labels.flush(ctx, dc.memberSegments?.() ?? []);
}

// ─── Moving Load Axle Visualization ──────────────────────────────

export interface MovingLoadAxleInfo {
  x: number;        // world X
  y: number;        // world Y
  weight: number;   // kN (positive = downward)
  /** Element direction cosine (dx/L) — needed to draw arrow perpendicular to element */
  cosTheta: number;
  /** Element direction sine (dy/L) */
  sinTheta: number;
}

const AXLE_COLOR = () => canvasTheme().amber;  // amber — distinct from regular load red
const AXLE_LABEL_COLOR = () => canvasTheme().amber;

/**
 * Draw moving load axles as amber arrows perpendicular to their host element.
 * The arrow represents the transverse component of the gravitational load
 * (weight × cos θ), drawn perpendicular to the element (toward +Z for horizontal beams).
 * For purely axial loads on vertical bars, arrows are not drawn.
 */
export function drawMovingLoadAxles(
  axles: MovingLoadAxleInfo[],
  dc: DrawContext,
): void {
  const { ctx } = dc;
  if (axles.length === 0) return;

  const ARROW_PX = 48;
  const HEAD_LEN = 10;
  const HEAD_HALF = 5;

  for (const axle of axles) {
    // Perpendicular component of gravitational load (weight × cosθ)
    const pPerp = axle.weight * Math.abs(axle.cosTheta);
    if (pPerp < 0.1) continue; // Skip purely axial loads (vertical bars)

    const base = dc.worldToScreen(axle.x, axle.y);

    // Perpendicular direction in world coords: (-sinθ, cosθ) is element-perpendicular
    // Arrow should point toward the element (like gravity pressing on it)
    // For a horizontal beam, perpendicular is +Z (up), arrow points down (toward beam)
    // So arrow goes FROM offset position TO base (application point)
    const perpWx = -axle.sinTheta;
    const perpWy = axle.cosTheta;

    // Compute screen-space perpendicular via worldToScreen
    const tipWorld = dc.worldToScreen(
      axle.x + perpWx * 0.01,
      axle.y + perpWy * 0.01,
    );
    const sPerpX = tipWorld.x - base.x;
    const sPerpY = tipWorld.y - base.y;
    const sPerpLen = Math.sqrt(sPerpX ** 2 + sPerpY ** 2);
    const snX = sPerpLen > 0 ? sPerpX / sPerpLen : 0;
    const snY = sPerpLen > 0 ? sPerpY / sPerpLen : -1;

    // Arrow starts from offset and points toward base
    const fromX = base.x + snX * ARROW_PX;
    const fromY = base.y + snY * ARROW_PX;
    const toX = base.x;
    const toY = base.y;

    // Arrow shaft
    ctx.strokeStyle = AXLE_COLOR();
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(fromX, fromY);
    ctx.lineTo(toX, toY);
    ctx.stroke();

    // Arrowhead (filled triangle) — perpendicular to arrow direction
    // Use element tangent direction in screen space for arrowhead wings
    const tangentWorld = dc.worldToScreen(
      axle.x + axle.cosTheta * 0.01,
      axle.y + axle.sinTheta * 0.01,
    );
    const tDx = tangentWorld.x - base.x;
    const tDy = tangentWorld.y - base.y;
    const tLen = Math.sqrt(tDx ** 2 + tDy ** 2);
    const txN = tLen > 0 ? tDx / tLen : 1;
    const tyN = tLen > 0 ? tDy / tLen : 0;

    ctx.fillStyle = AXLE_COLOR();
    ctx.beginPath();
    ctx.moveTo(toX, toY);
    ctx.lineTo(toX + snX * HEAD_LEN + txN * HEAD_HALF, toY + snY * HEAD_LEN + tyN * HEAD_HALF);
    ctx.lineTo(toX + snX * HEAD_LEN - txN * HEAD_HALF, toY + snY * HEAD_LEN - tyN * HEAD_HALF);
    ctx.closePath();
    ctx.fill();

    // Small circle at application point
    ctx.beginPath();
    ctx.arc(toX, toY, 3, 0, Math.PI * 2);
    ctx.fill();

    // Weight label (perpendicular component)
    ctx.font = 'bold 12px sans-serif';
    ctx.fillStyle = AXLE_LABEL_COLOR();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fixedQuantity(axle.weight, 'force', 0, canvasUnitSystem()), fromX + snX * 10, fromY + snY * 10);
    ctx.textAlign = 'start'; // reset
    ctx.textBaseline = 'alphabetic';
  }
}

function drawSymbol(ctx: CanvasRenderingContext2D, x: number, y: number, sign: string, size: number) {
  ctx.beginPath();
  // Horizontal line (always drawn for both + and -)
  ctx.moveTo(x - size, y);
  ctx.lineTo(x + size, y);
  ctx.stroke();

  if (sign === '+') {
    // Vertical line
    ctx.beginPath();
    ctx.moveTo(x, y - size);
    ctx.lineTo(x, y + size);
    ctx.stroke();
  }
}
