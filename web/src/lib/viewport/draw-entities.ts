/**
 * Pure drawing functions for the 2D canvas viewport.
 *
 * Each function receives the canvas context and all needed data as
 * arguments so it never reads from Svelte stores directly.
 */

import { userComponent, along, twoD } from '../axes/display';
import { drawMomentSymbol } from '../canvas/draw-loads';
import type { LabelCollector } from '../canvas/label-layout';
import { addMemberTags } from '../canvas/member-tags';
import {
  TWO_D_DISPLACEMENT_LABELS,
  TWO_D_NODAL_LOAD_LABELS,
  TWO_D_REACTION_LABELS,
  get2DDisplayMoment,
  get2DDisplayReactionVertical,
} from '../geometry/coordinate-system';
import { canvasTheme } from '../canvas/theme';
import { canvasUnitSystem, canvasLoadScale } from '../canvas/canvas-units';
import { displacementText, fixedQuantity, plainQuantity } from '../utils/unit-format';

// ── Shared types for draw-entity parameters ──────────────────────────

export interface ScreenPoint {
  x: number;
  y: number;
}

export type WorldToScreenFn = (wx: number, wy: number) => ScreenPoint;
export type ScreenToWorldFn = (sx: number, sy: number) => { x: number; y: number };

// ── Constants ────────────────────────────────────────────────────────

export { ELEMENT_PALETTE } from './element-colour';
import { colourCategory, categoryCss } from './element-colour';

// ── Grid & Axes ──────────────────────────────────────────────────────

export function drawGrid(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  gridSize: number,
  worldToScreen: WorldToScreenFn,
  screenToWorld: ScreenToWorldFn,
): void {
  ctx.strokeStyle = canvasTheme().grid;
  ctx.lineWidth = 1;

  const topLeft = screenToWorld(0, 0);
  const bottomRight = screenToWorld(width, height);

  // Zoomed far out, a line every grid step would fill the screen (and, at a
  // kilometre on screen, take seconds to stroke): show every 5th, 10th, 50th…
  // line instead, so they stay apart. Snapping still uses the grid itself.
  const pxPerM = Math.abs(worldToScreen(1, 0).x - worldToScreen(0, 0).x);
  const step = gridStepOnScreen(gridSize, pxPerM);

  const startX = Math.floor(topLeft.x / step) * step;
  const endX = Math.ceil(bottomRight.x / step) * step;
  const startY = Math.floor(bottomRight.y / step) * step;
  const endY = Math.ceil(topLeft.y / step) * step;
  gridSize = step;

  for (let x = startX; x <= endX; x += gridSize) {
    const sx = worldToScreen(x, 0).x;
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, height);
    ctx.stroke();
  }

  for (let y = startY; y <= endY; y += gridSize) {
    const sy = worldToScreen(0, y).y;
    ctx.beginPath();
    ctx.moveTo(0, sy);
    ctx.lineTo(width, sy);
    ctx.stroke();
  }
}

/** Lines closer than this on screen are thinned out. */
const GRID_MIN_PX = 8;

/**
 * The spacing the grid is drawn at: the grid size, or the smallest of its
 * multiples by 5, 10, 50, 100… that keeps lines at least GRID_MIN_PX apart.
 */
export function gridStepOnScreen(gridSize: number, pxPerM: number): number {
  let step = gridSize > 0 ? gridSize : 1;
  if (!(pxPerM > 0)) return step;
  for (let k = 0; step * pxPerM < GRID_MIN_PX && k < 40; k++) step *= k % 2 === 0 ? 5 : 2;
  return step;
}

/**
 * How much room the corner axis indicator needs, measured up from the bottom.
 *
 * Exported because overlays share that corner and were colliding with it: the
 * axial colour key started at `height - 80` while the gizmo's Z label reached
 * `height - 81`, so the two occupied the same pixels and neither was legible.
 *
 * A constant rather than a number repeated in each overlay — the gizmo can grow
 * and everything that avoids it should move with it, instead of drifting into
 * it one edit at a time.
 */
export const AXES_GIZMO_BASE = 40;
export const AXES_GIZMO_ARM = 25;
/** Total vertical extent, label included, from the bottom edge upward. */
export const AXES_GIZMO_HEIGHT = AXES_GIZMO_BASE + AXES_GIZMO_ARM + 18;

export function drawAxes(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  worldToScreen: WorldToScreenFn,
): void {
  ctx.strokeStyle = canvasTheme().axis;
  ctx.lineWidth = 1;

  const axisY = worldToScreen(0, 0).y;
  ctx.beginPath();
  ctx.moveTo(0, axisY);
  ctx.lineTo(width, axisY);
  ctx.stroke();

  const axisX = worldToScreen(0, 0).x;
  ctx.beginPath();
  ctx.moveTo(axisX, 0);
  ctx.lineTo(axisX, height);
  ctx.stroke();

  // Corner axis indicator (bottom-left)
  const cx = 40, cy = height - AXES_GIZMO_BASE, len = AXES_GIZMO_ARM;
  ctx.lineWidth = 2;
  const colors: Record<string, string> = { X: '#e5482a', Y: '#44cc44', Z: '#4488ff' };
  const h = along(0), v = along(2);
  ctx.font = '11px sans-serif';
  ctx.strokeStyle = colors[h.name];
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + userComponent(0, len, 'vector'), cy); ctx.stroke();
  ctx.fillStyle = colors[h.name];
  ctx.fillText(h.name, h.sign > 0 ? cx + len + 3 : cx - len - 11, cy + 4);
  ctx.strokeStyle = colors[v.name];
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - userComponent(2, len, 'vector')); ctx.stroke();
  ctx.fillStyle = colors[v.name];
  ctx.fillText(v.name, cx - 4, v.sign > 0 ? cy - len - 5 : cy + len + 11);
}

// ── Nodes ────────────────────────────────────────────────────────────

export function drawNode(
  ctx: CanvasRenderingContext2D,
  node: { id: number; x: number; y: number },
  worldToScreen: WorldToScreenFn,
  isSelected: boolean,
  showNodeLabels: boolean,
): void {
  const screen = worldToScreen(node.x, node.y);

  ctx.beginPath();
  ctx.arc(screen.x, screen.y, isSelected ? 6 : 4, 0, Math.PI * 2);
  ctx.fillStyle = isSelected ? canvasTheme().selected : canvasTheme().node;
  ctx.fill();

  // Node ID
  if (showNodeLabels) {
    ctx.fillStyle = '#fff';
    ctx.font = '10px sans-serif';
    ctx.fillText(node.id.toString(), screen.x + 10, screen.y - 10);
  }
}

// ── Element color ────────────────────────────────────────────────────

export function getElementColor(
  elem: { id: number; type?: string; materialId: number; sectionId: number },
  elementColorMode: string,
  groupOf?: (elementId: number) => number | undefined,
): string {
  const cat = colourCategory(elem, elementColorMode, groupOf);
  if (cat !== null) return categoryCss(cat);
  // Default: differentiate frame vs truss by color
  return elem.type === 'truss' ? canvasTheme().memberTruss : canvasTheme().member;
}

// ── Elements ─────────────────────────────────────────────────────────

export interface DrawElementOpts {
  worldToScreen: WorldToScreenFn;
  isSelected: boolean;
  elementColorMode: string;
  /** Each member's group, for colouring by group. */
  groupOf?: (elementId: number) => number | undefined;
  showElementLabels: boolean;
  showLengths: boolean;
  zoom: number;
  diagramType: string;
  /** Pre-computed world length of the element */
  worldLength: number;
  /**
   * The frame's label collector. With it, the member's number and its length are laid out with
   * every other label, off the members; without it (a caller that has none) they are written
   * beside the member's midpoint as before.
   */
  labels?: LabelCollector;
}

export function drawElement(
  ctx: CanvasRenderingContext2D,
  elem: {
    id: number;
    type: string;
    nodeI: number;
    nodeJ: number;
    materialId: number;
    sectionId: number;
    releaseI?: { my: boolean; mz: boolean; t: boolean; slide?: 'x' | 'z'; slideAxis?: 'global' | 'local' };
    releaseJ?: { my: boolean; mz: boolean; t: boolean; slide?: 'x' | 'z'; slideAxis?: 'global' | 'local' };
  },
  ni: { x: number; y: number },
  nj: { x: number; y: number },
  opts: DrawElementOpts,
  colorOverride?: string,
  nodeBarCount?: Map<number, number>,
): void {
  const si = opts.worldToScreen(ni.x, ni.y);
  const sj = opts.worldToScreen(nj.x, nj.y);
  const baseColor = colorOverride ?? getElementColor(elem, opts.elementColorMode, opts.groupOf);

  ctx.beginPath();
  ctx.moveTo(si.x, si.y);
  ctx.lineTo(sj.x, sj.y);
  ctx.strokeStyle = opts.isSelected ? '#e8705f' : baseColor;
  ctx.lineWidth = opts.isSelected ? 4.5 : 3.5;
  if (elem.type === 'truss' && opts.diagramType !== 'axialColor') {
    ctx.setLineDash([8, 4]);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Draw hinges (articulaciones) — offset depends on bar count at node
  const dx = sj.x - si.x;
  const dy = sj.y - si.y;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len < 1) return;
  const hingeRadius = Math.max(8, 4 / opts.zoom);
  const OFFSET_PX = 12;
  const MAX_OFFSET_FRAC = 0.08;

  const hasHingeStart = elem.releaseI?.mz === true;
  const hasHingeEnd = elem.releaseJ?.mz === true;

  const hingeColor = opts.isSelected ? '#e8705f' : baseColor;
  if (hasHingeStart) {
    const count = nodeBarCount?.get(elem.nodeI) ?? 1;
    // <=2 bars: centered on node (offset=0). >=3 bars: small offset along element
    const offsetFrac = count >= 3 ? Math.min(OFFSET_PX / len, MAX_OFFSET_FRAC) : 0;
    const hx = si.x + dx * offsetFrac;
    const hy = si.y + dy * offsetFrac;
    ctx.beginPath();
    ctx.arc(hx, hy, hingeRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#0a0a1e';
    ctx.fill();
    ctx.strokeStyle = hingeColor;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  if (hasHingeEnd) {
    const count = nodeBarCount?.get(elem.nodeJ) ?? 1;
    const offsetFrac = count >= 3 ? Math.min(OFFSET_PX / len, MAX_OFFSET_FRAC) : 0;
    const hx = sj.x - dx * offsetFrac;
    const hy = sj.y - dy * offsetFrac;
    ctx.beginPath();
    ctx.arc(hx, hy, hingeRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#0a0a1e';
    ctx.fill();
    ctx.strokeStyle = hingeColor;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  // Sliding joints (deslizaderas): a mechanical slider glyph — two parallel
  // rails along the released direction with arrow tips, distinct from the hinge
  // circle. Drawn slightly offset along the bar so it sits beside the node.
  // ux,uy = bar unit vector in screen space.
  const ux = dx / len, uy = dy / len;
  const slideI = elem.releaseI?.slide;
  const slideJ = elem.releaseJ?.slide;
  if (slideI) {
    const count = nodeBarCount?.get(elem.nodeI) ?? 1;
    const off = count >= 2 ? Math.min(OFFSET_PX / len, MAX_OFFSET_FRAC) : 0.04;
    drawSliderGlyph(ctx, si.x + dx * off, si.y + dy * off, slideI, elem.releaseI?.slideAxis ?? 'global', ux, uy, hingeRadius, hingeColor);
  }
  if (slideJ) {
    const count = nodeBarCount?.get(elem.nodeJ) ?? 1;
    const off = count >= 2 ? Math.min(OFFSET_PX / len, MAX_OFFSET_FRAC) : 0.04;
    drawSliderGlyph(ctx, sj.x - dx * off, sj.y - dy * off, slideJ, elem.releaseJ?.slideAxis ?? 'global', ux, uy, hingeRadius, hingeColor);
  }

  // Element label
  const midX = (si.x + sj.x) / 2;
  const midY = (si.y + sj.y) / 2;
  // Normal offset to avoid overlapping the line
  const nx = -dy / len * 14;
  const ny = dx / len * 14;

  if (opts.labels && (opts.showElementLabels || opts.showLengths)) {
    // Laid out with every other label, off the members: written straight at the midpoint they
    // crossed a column's line and sat on the loads' values.
    addMemberTags(opts.labels, si, sj, elem.id,
      opts.showElementLabels ? { text: `E${elem.id}`, colour: '#aaf' } : null,
      opts.showLengths ? { text: fixedQuantity(opts.worldLength, 'length', 2, canvasUnitSystem()), colour: '#8c8' } : null);
    return;
  }

  if (opts.showElementLabels) {
    ctx.fillStyle = '#aaf';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`E${elem.id}`, midX + nx, midY + ny);
    ctx.textAlign = 'left';
  }

  if (opts.showLengths) {
    ctx.fillStyle = '#8c8';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    const offset = opts.showElementLabels ? 12 : 0;
    ctx.fillText(fixedQuantity(opts.worldLength, 'length', 2, canvasUnitSystem()), midX + nx, midY + ny + offset);
    ctx.textAlign = 'left';
  }
}

/**
 * Draw a sliding-joint glyph centered at (cx, cy) in screen space. The "rails"
 * run along the released (free-to-slide) direction with arrow tips; the member
 * is constrained perpendicular to them. (barUx, barUy) is the bar's screen-space
 * unit vector, used for `local` slides.
 *
 * Released direction in screen space (the glyph is symmetric, so sign / the
 * canvas Y-flip don't matter):
 *   - global x → horizontal      - global z → vertical
 *   - local  x → along the bar   - local  z → perpendicular to the bar
 */
function drawSliderGlyph(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number,
  slide: 'x' | 'z', axis: 'global' | 'local',
  barUx: number, barUy: number,
  r: number, color: string,
): void {
  let dirX: number, dirY: number;
  if (axis === 'local') {
    if (slide === 'x') { dirX = barUx; dirY = barUy; }
    else { dirX = -barUy; dirY = barUx; }
  } else {
    if (slide === 'x') { dirX = 1; dirY = 0; }
    else { dirX = 0; dirY = 1; }
  }
  const m = Math.hypot(dirX, dirY) || 1;
  dirX /= m; dirY /= m;
  const px = -dirY, py = dirX; // perpendicular (rail separation)
  const half = r * 1.25;       // rail half-length (along slide dir)
  const sep = r * 0.62;        // half rail separation (perp)

  ctx.save();
  // Dark backing disc for contrast against bars/diagrams.
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.95, 0, Math.PI * 2);
  ctx.fillStyle = '#0a0a1e';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  // Two rails parallel to the slide direction.
  for (const sgn of [1, -1]) {
    const ox = px * sep * sgn, oy = py * sep * sgn;
    ctx.beginPath();
    ctx.moveTo(cx + ox - dirX * half, cy + oy - dirY * half);
    ctx.lineTo(cx + ox + dirX * half, cy + oy + dirY * half);
    ctx.stroke();
  }
  // Arrow tips at both ends of the rails — communicates "slides this way".
  const a = r * 0.42;
  for (const endSgn of [1, -1]) {
    const tx = cx + dirX * half * endSgn, ty = cy + dirY * half * endSgn;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx - dirX * a * endSgn + px * a * 0.7, ty - dirY * a * endSgn + py * a * 0.7);
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx - dirX * a * endSgn - px * a * 0.7, ty - dirY * a * endSgn - py * a * 0.7);
    ctx.stroke();
  }
  ctx.restore();
}

// ── Support visual angle ─────────────────────────────────────────────

/** Compute the visual rotation angle (radians) for any support with angle/isGlobal.
 *  For rollerX base=0 deg, rollerZ base=90 deg. For fixed/pinned/spring base=0 deg.
 *  When isGlobal===false, adds element angle at the node. */
export function getSupportVisualAngle(
  sup: { type: string; nodeId: number; angle?: number; isGlobal?: boolean },
  getElementAngleAtNode: (nodeId: number) => number,
): number {
  const baseAngleDeg = (sup.type === 'rollerY' || sup.type === 'rollerZ') ? 90 : 0;
  let angleDeg = baseAngleDeg;
  if (sup.isGlobal === false) {
    const elemAngle = getElementAngleAtNode(sup.nodeId);
    angleDeg = (elemAngle * 180 / Math.PI) + baseAngleDeg;
  }
  angleDeg += (sup.angle ?? 0);
  return angleDeg * Math.PI / 180;
}

// ── Supports ─────────────────────────────────────────────────────────

export function drawSupport(
  ctx: CanvasRenderingContext2D,
  sup: {
    id: number;
    nodeId: number;
    type: string;
    dx?: number;
    dy?: number;
    drz?: number;
    angle?: number;
    isGlobal?: boolean;
  },
  screen: ScreenPoint,
  isSelected: boolean,
  getElementAngleAtNode: (nodeId: number) => number,
): void {
  const size = 15;

  if (isSelected) {
    ctx.shadowColor = canvasTheme().selected;
    ctx.shadowBlur = 12;
  }

  ctx.fillStyle = isSelected ? canvasTheme().selected : canvasTheme().support;
  ctx.strokeStyle = isSelected ? canvasTheme().selected : canvasTheme().support;
  ctx.lineWidth = 2;

  if (sup.type === 'fixed') {
    const angle = getSupportVisualAngle(sup, getElementAngleAtNode);
    ctx.save();
    ctx.translate(screen.x, screen.y);
    ctx.rotate(angle);
    ctx.fillRect(-size, 0, size * 2, size / 2);
    for (let i = -size; i <= size; i += 6) {
      ctx.beginPath();
      ctx.moveTo(i, size / 2);
      ctx.lineTo(i - 5, size);
      ctx.stroke();
    }
    ctx.restore();
  } else if (sup.type === 'pinned') {
    const angle = getSupportVisualAngle(sup, getElementAngleAtNode);
    ctx.save();
    ctx.translate(screen.x, screen.y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-size, size);
    ctx.lineTo(size, size);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  } else if (sup.type === 'rollerX' || sup.type === 'rollerY' || sup.type === 'rollerZ') {
    // Unified roller drawing with rotation and 2 circles
    const angle = getSupportVisualAngle(sup, getElementAngleAtNode);
    ctx.save();
    ctx.translate(screen.x, screen.y);
    ctx.rotate(angle);
    // Triangle
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-size / 2, size * 0.7);
    ctx.lineTo(size / 2, size * 0.7);
    ctx.closePath();
    ctx.stroke();
    // 2 circles
    const circleR = 3;
    const circleY = size * 0.7 + circleR + 1;
    ctx.beginPath();
    ctx.arc(-4, circleY, circleR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(4, circleY, circleR, 0, Math.PI * 2);
    ctx.stroke();
    // Ground line
    const groundY = circleY + circleR + 1;
    ctx.beginPath();
    ctx.moveTo(-size, groundY);
    ctx.lineTo(size, groundY);
    ctx.stroke();
    ctx.restore();
  } else if (sup.type === 'spring') {
    // Draw spring symbol: zigzag line going down from node
    const springAngle = getSupportVisualAngle(sup, getElementAngleAtNode);
    ctx.save();
    ctx.translate(screen.x, screen.y);
    ctx.rotate(springAngle);
    ctx.strokeStyle = isSelected ? canvasTheme().selected : canvasTheme().support;
    ctx.fillStyle = isSelected ? canvasTheme().selected : canvasTheme().support;
    ctx.lineWidth = 2;
    const nCoils = 4;
    const springH = size * 1.5;
    const springW = size * 0.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 3); // short lead-in
    for (let i = 0; i < nCoils; i++) {
      const y0 = 3 + (i / nCoils) * springH;
      const y1 = 3 + ((i + 0.5) / nCoils) * springH;
      const y2 = 3 + ((i + 1) / nCoils) * springH;
      ctx.lineTo(springW, y0 + (y1 - y0) * 0.5);
      ctx.lineTo(-springW, y1 + (y2 - y1) * 0.5);
    }
    ctx.lineTo(0, 3 + springH);
    ctx.lineTo(0, 3 + springH + 3); // lead-out
    ctx.stroke();
    // Ground line at bottom
    const groundY = 3 + springH + 3;
    ctx.beginPath();
    ctx.moveTo(-size, groundY);
    ctx.lineTo(size, groundY);
    ctx.stroke();
    ctx.restore();
  }

  // Reset shadow
  if (isSelected) {
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
  }

  // Draw prescribed displacement indicators
  drawPrescribedDisp(ctx, screen, sup, size);
}

// ── Prescribed Displacements ─────────────────────────────────────────

/**
 * Draw small arrows/arcs near the support indicating prescribed displacements. The settlement is
 * `dz` and the rotation `dry`, as the store keeps them (`updateSupport`); `dy` and `drz` are the
 * legacy names a file may still carry. Reading only those, a settlement typed in the table or
 * the edit panel was solved but never drawn.
 */
export function drawPrescribedDisp(
  ctx: CanvasRenderingContext2D,
  screen: { x: number; y: number },
  sup: { dx?: number; dz?: number; dry?: number; dy?: number; drz?: number },
  size: number,
): void {
  const dz = sup.dz ?? sup.dy;
  const dry = sup.dry ?? sup.drz;
  const hasDx = sup.dx !== undefined && sup.dx !== 0;
  const hasDz = dz !== undefined && dz !== 0;
  const hasDry = dry !== undefined && dry !== 0;
  if (!hasDx && !hasDz && !hasDry) return;

  const arrowLen = 20;
  const headLen = 6;
  const offset = size + 8; // start offset from node

  ctx.lineWidth = 2;
  ctx.strokeStyle = '#e9c46a';
  ctx.fillStyle = '#e9c46a';
  ctx.font = '10px sans-serif';
  ctx.textBaseline = 'middle';

  // dx: horizontal arrow
  if (hasDx) {
    const dir = sup.dx! > 0 ? 1 : -1;
    const startX = screen.x + dir * 4;
    const endX = startX + dir * arrowLen;
    const ay = screen.y - offset;

    ctx.beginPath();
    ctx.moveTo(startX, ay);
    ctx.lineTo(endX, ay);
    ctx.stroke();
    // Arrowhead
    ctx.beginPath();
    ctx.moveTo(endX, ay);
    ctx.lineTo(endX - dir * headLen, ay - 3);
    ctx.lineTo(endX - dir * headLen, ay + 3);
    ctx.closePath();
    ctx.fill();
    // Label
    ctx.textAlign = dir > 0 ? 'left' : 'right';
    ctx.fillText(`\u03B4${twoD.horizontal.toLowerCase()}=${displacementText(twoD.x(sup.dx!), 1, canvasUnitSystem())}`, endX + dir * 3, ay);
  }

  // dz: displayed vertical arrow in the 2D XZ presentation
  if (hasDz) {
    const dir = dz! < 0 ? 1 : -1; // screen direction (positive screen Y = down)
    const startY = screen.y + dir * 4;
    const endY = startY + dir * arrowLen;
    const ax = screen.x + offset;

    ctx.beginPath();
    ctx.moveTo(ax, startY);
    ctx.lineTo(ax, endY);
    ctx.stroke();
    // Arrowhead
    ctx.beginPath();
    ctx.moveTo(ax, endY);
    ctx.lineTo(ax - 3, endY - dir * headLen);
    ctx.lineTo(ax + 3, endY - dir * headLen);
    ctx.closePath();
    ctx.fill();
    // Label
    ctx.textAlign = 'left';
    ctx.textBaseline = dir > 0 ? 'top' : 'bottom';
    ctx.fillText(`\u03B4${twoD.vertical.toLowerCase()}=${displacementText(twoD.z(dz!), 1, canvasUnitSystem())}`, ax + 5, endY);
    ctx.textBaseline = 'middle';
  }

  // dry: curved arrow arc
  if (hasDry) {
    const dir = dry! > 0 ? 1 : -1; // CCW positive
    const r = 14;
    const cx = screen.x - offset - r;
    const cy = screen.y;
    const startAngle = dir > 0 ? -Math.PI * 0.3 : Math.PI * 0.3;
    const endAngle = dir > 0 ? Math.PI * 0.3 : -Math.PI * 0.3;

    ctx.beginPath();
    ctx.arc(cx, cy, r, startAngle, endAngle, dir < 0);
    ctx.stroke();
    // Arrowhead at end of arc
    const tipX = cx + r * Math.cos(endAngle);
    const tipY = cy + r * Math.sin(endAngle);
    const tangentAngle = endAngle + (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - headLen * Math.cos(tangentAngle) - 3 * Math.sin(tangentAngle),
               tipY - headLen * Math.sin(tangentAngle) + 3 * Math.cos(tangentAngle));
    ctx.lineTo(tipX - headLen * Math.cos(tangentAngle) + 3 * Math.sin(tangentAngle),
               tipY - headLen * Math.sin(tangentAngle) - 3 * Math.cos(tangentAngle));
    ctx.closePath();
    ctx.fill();
    // Label
    ctx.textAlign = 'right';
    ctx.fillText(`\u03B4${TWO_D_DISPLACEMENT_LABELS.rotation}=${(twoD.rot(dry!) * 1000).toFixed(2)}mrad`, cx - 3, cy);
  }
}

// ── Nodal Loads ──────────────────────────────────────────────────────

/**
 * Draw a nodal load.
 *
 * The VALUES are handed to the frame's label collector rather than drawn here,
 * for the same reason as every other load: a nodal force sits exactly where the
 * node number and the members meeting it already are, so its label is the one
 * most likely to be written across something. Where it fits cannot be decided
 * from inside this function, which sees one load and nothing else.
 */
export function drawNodalLoad(
  ctx: CanvasRenderingContext2D,
  screen: ScreenPoint,
  loadData: { fx: number; fy?: number; fz?: number; mz?: number; my?: number },
  caseColor: string | undefined,
  caseName: string | undefined,
  labels: LabelCollector,
): void {
  const K = canvasLoadScale();
  const arrowLen = 40 * K;
  const color = caseColor ?? canvasTheme().accent;
  const prefix = caseName ? `${caseName}: ` : '';
  const vertical = loadData.fz ?? loadData.fy ?? 0;
  const moment = loadData.my ?? loadData.mz ?? 0;

  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;

  if (Math.abs(vertical) > 0.001) {
    const dir = vertical < 0 ? 1 : -1;
    ctx.beginPath();
    ctx.moveTo(screen.x, screen.y - arrowLen * dir);
    ctx.lineTo(screen.x, screen.y);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(screen.x, screen.y);
    ctx.lineTo(screen.x - 5 * K, screen.y - 10 * K * dir);
    ctx.lineTo(screen.x + 5 * K, screen.y - 10 * K * dir);
    ctx.closePath();
    ctx.fill();

    labels.block({ x1: screen.x, y1: screen.y, x2: screen.x, y2: screen.y - arrowLen * dir });
    labels.add({
      text: `${prefix}${TWO_D_NODAL_LOAD_LABELS.vertical}=${plainQuantity(Math.abs(vertical), 'force', 2, canvasUnitSystem())}`,
      colour: color,
      font: '12px sans-serif',
      box: {
        x: screen.x + 10, y: screen.y - arrowLen / 2 * dir,
        // Width is measured at draw time; whatever is put here is ignored.
        width: 0, height: 14,
        dirX: 1, dirY: 0, sweep: 'any', anchorX: 'left',
        priority: Math.abs(vertical),
      },
    });
  }

  if (Math.abs(loadData.fx) > 0.001) {
    const dir = loadData.fx > 0 ? 1 : -1;
    ctx.beginPath();
    ctx.moveTo(screen.x - arrowLen * dir, screen.y);
    ctx.lineTo(screen.x, screen.y);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(screen.x, screen.y);
    ctx.lineTo(screen.x - 10 * K * dir, screen.y - 5 * K);
    ctx.lineTo(screen.x - 10 * K * dir, screen.y + 5 * K);
    ctx.closePath();
    ctx.fill();

    labels.block({ x1: screen.x, y1: screen.y, x2: screen.x - arrowLen * dir, y2: screen.y });
    labels.add({
      text: `${prefix}${TWO_D_NODAL_LOAD_LABELS.horizontal}=${plainQuantity(Math.abs(loadData.fx), 'force', 2, canvasUnitSystem())}`,
      colour: color,
      /*
       * A horizontal force is drawn as a horizontal arrow, so its value has
       * nowhere to go along the arrow — either end is on the node or past the
       * tip. It is offered the tail end, ANCHORED ON THE SIDE THE ARROW COMES
       * FROM so it reads outward from the structure, and told to escape
       * vertically first, which is the direction with room.
       *
       * The anchor is what keeps it close: this used to shift the position by
       * a fixed 96 px to fake right-alignment, which is both a guess about the
       * text width and, whenever the guess was long, a value floating out in
       * empty canvas away from the node it belongs to.
       */
      font: '12px sans-serif',
      box: {
        x: screen.x - arrowLen * dir - 6 * dir, y: screen.y - 10,
        width: 0, height: 14,
        dirX: 0, dirY: -1, sweep: 'any',
        anchorX: dir > 0 ? 'right' : 'left',
        priority: Math.abs(loadData.fx),
      },
    });
  }

  // Moment (curved arrow) — reuses drawMomentSymbol for consistent visuals
  if (Math.abs(moment) > 0.001) {
    const r = 18 * K;
    drawMomentSymbol(ctx, screen.x, screen.y, moment, color, r, K);

    labels.add({
      text: `${prefix}${TWO_D_NODAL_LOAD_LABELS.moment}=${plainQuantity(Math.abs(moment), 'moment', 2, canvasUnitSystem())}`,
      colour: color,
      font: '12px sans-serif',
      box: {
        x: screen.x + r + 5, y: screen.y - r,
        width: 0, height: 14,
        dirX: 1, dirY: 0, sweep: 'any', anchorX: 'left',
        priority: Math.abs(moment),
      },
    });
  }
}

// ── Reactions ────────────────────────────────────────────────────────

export interface ReactionData {
  nodeId: number;
  rx: number;
  ry?: number;
  rz?: number;
  mz?: number;
  my?: number;
}

export function drawReactions(
  ctx: CanvasRenderingContext2D,
  reactions: ReactionData[],
  getNodeScreen: (nodeId: number) => ScreenPoint | null,
): boolean {
  let painted = false;
  for (const r of reactions) {
    const s = getNodeScreen(r.nodeId);
    if (!s) continue;

    const arrowLen = 35;
    const headSize = 7;

    const vertical = get2DDisplayReactionVertical(r);
    const moment = get2DDisplayMoment(r);

    // Draw displayed vertical reaction — arrow shows force FROM support ON structure
    if (Math.abs(vertical) > 0.001) {
      const dir = vertical > 0 ? 1 : -1;
      const x = s.x;
      const y1 = s.y + dir * arrowLen;
      const y2 = s.y;

      ctx.strokeStyle = '#00e676';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y1);
      ctx.lineTo(x, y2);
      ctx.stroke();
      painted = true;

      // Arrowhead pointing toward the node
      ctx.fillStyle = '#00e676';
      ctx.beginPath();
      ctx.moveTo(x, y2);
      ctx.lineTo(x - headSize * 0.5, y2 + dir * headSize);
      ctx.lineTo(x + headSize * 0.5, y2 + dir * headSize);
      ctx.closePath();
      ctx.fill();

      // Label — absolute value + unit (direction given by arrow)
      ctx.font = 'bold 10px sans-serif';
      ctx.fillStyle = '#00e676';
      ctx.textAlign = 'center';
      ctx.fillText(`${TWO_D_REACTION_LABELS.vertical}=${fixedQuantity(Math.abs(vertical), 'force', 2, canvasUnitSystem())}`, x, y1 + dir * 12);
    }

    // Draw Rx (horizontal reaction) — arrow shows force FROM support ON structure
    if (Math.abs(r.rx) > 0.001) {
      const dir = r.rx > 0 ? 1 : -1; // positive Rx = rightward arrow (support pushes right)
      const y = s.y;
      const x1 = s.x - dir * arrowLen;
      const x2 = s.x;

      ctx.strokeStyle = '#00e676';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x1, y);
      ctx.lineTo(x2, y);
      ctx.stroke();
      painted = true;

      ctx.fillStyle = '#00e676';
      ctx.beginPath();
      ctx.moveTo(x2, y);
      ctx.lineTo(x2 - dir * headSize, y - headSize * 0.5);
      ctx.lineTo(x2 - dir * headSize, y + headSize * 0.5);
      ctx.closePath();
      ctx.fill();

      ctx.font = 'bold 10px sans-serif';
      ctx.fillStyle = '#00e676';
      ctx.textAlign = 'center';
      ctx.fillText(`${TWO_D_REACTION_LABELS.horizontal}=${fixedQuantity(Math.abs(r.rx), 'force', 2, canvasUnitSystem())}`, x1 - dir * 5, y - 8);
    }

    // Draw displayed moment reaction as arc arrow — shows moment FROM support ON structure
    if (Math.abs(moment) > 0.001) {
      const radius = 18;
      const startAngle = -Math.PI * 0.7;
      const endAngle = Math.PI * 0.2;
      const ccw = moment < 0;

      ctx.strokeStyle = '#00e676';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, radius, startAngle, endAngle, ccw);
      ctx.stroke();
      painted = true;

      // Small arrowhead at end of arc
      const tipAngle = ccw ? startAngle : endAngle;
      const tx = s.x + radius * Math.cos(tipAngle);
      const ty = s.y + radius * Math.sin(tipAngle);
      ctx.fillStyle = '#00e676';
      ctx.beginPath();
      ctx.arc(tx, ty, 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = 'bold 10px sans-serif';
      ctx.fillStyle = '#00e676';
      ctx.textAlign = 'center';
      ctx.fillText(`${TWO_D_REACTION_LABELS.moment}=${fixedQuantity(Math.abs(moment), 'moment', 2, canvasUnitSystem())}`, s.x, s.y - radius - 5);
    }
  }
  ctx.textAlign = 'left'; // reset
  return painted;
}

// ── Constraint Forces (2D) ────────────────────────────────────────────

export interface ConstraintForceData {
  nodeId: number;
  dof: string;
  force: number;
}

export function drawConstraintForces(
  ctx: CanvasRenderingContext2D,
  forces: ConstraintForceData[],
  getNodeScreen: (nodeId: number) => ScreenPoint | null,
): void {
  if (!forces || forces.length === 0) return;
  const arrowLen = 35;
  const headSize = 7;
  const C = '#f0a500';
  for (const cf of forces) {
    if (Math.abs(cf.force) < 0.001) continue;
    const s = getNodeScreen(cf.nodeId);
    if (!s) continue;
    const isVertical = cf.dof === 'uy' || cf.dof === 'uz';
    const isRotational = cf.dof === 'rz' || cf.dof === 'ry';
    if (isVertical) {
      const dir = cf.force > 0 ? 1 : -1;
      const y1 = s.y + dir * arrowLen;
      ctx.strokeStyle = C; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(s.x, y1); ctx.lineTo(s.x, s.y); ctx.stroke();
      ctx.fillStyle = C; ctx.beginPath();
      ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - headSize * 0.5, s.y + dir * headSize); ctx.lineTo(s.x + headSize * 0.5, s.y + dir * headSize);
      ctx.closePath(); ctx.fill();
      ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`${TWO_D_REACTION_LABELS.vertical}=${fixedQuantity(Math.abs(cf.force), 'force', 2, canvasUnitSystem())}`, s.x, y1 + dir * 12);
    } else if (cf.dof === 'ux') {
      const dir = cf.force > 0 ? 1 : -1;
      const x1 = s.x - dir * arrowLen;
      ctx.strokeStyle = C; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x1, s.y); ctx.lineTo(s.x, s.y); ctx.stroke();
      ctx.fillStyle = C; ctx.beginPath();
      ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - dir * headSize, s.y - headSize * 0.5); ctx.lineTo(s.x - dir * headSize, s.y + headSize * 0.5);
      ctx.closePath(); ctx.fill();
      ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`${TWO_D_REACTION_LABELS.horizontal}=${fixedQuantity(Math.abs(cf.force), 'force', 2, canvasUnitSystem())}`, x1 - dir * 5, s.y - 8);
    } else if (isRotational) {
      const radius = 18;
      ctx.strokeStyle = C; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(s.x, s.y, radius, -Math.PI * 0.7, Math.PI * 0.2, cf.force < 0); ctx.stroke();
      const tipAngle = cf.force < 0 ? -Math.PI * 0.7 : Math.PI * 0.2;
      ctx.fillStyle = C; ctx.beginPath(); ctx.arc(s.x + radius * Math.cos(tipAngle), s.y + radius * Math.sin(tipAngle), 3, 0, Math.PI * 2); ctx.fill();
      ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`${TWO_D_REACTION_LABELS.moment}=${fixedQuantity(Math.abs(cf.force), 'moment', 2, canvasUnitSystem())}`, s.x, s.y - radius - 5);
    }
  }
  ctx.textAlign = 'left';
}

// ── Tooltip ──────────────────────────────────────────────────────────

export function drawTooltip(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  lines: string[],
  canvasWidth: number,
  canvasHeight: number,
): void {
  ctx.font = '11px monospace';
  const padding = 6;
  const lineH = 15;
  const maxW = Math.max(...lines.map(l => ctx.measureText(l).width));
  const w = maxW + padding * 2;
  const h = lines.length * lineH + padding * 2;

  // Keep tooltip inside canvas
  let x = sx;
  let y = sy;
  if (x + w > canvasWidth) x = sx - w - 20;
  if (y + h > canvasHeight) y = canvasHeight - h;
  if (y < 0) y = 0;

  ctx.fillStyle = 'rgba(22, 33, 62, 0.92)';
  ctx.strokeStyle = '#0f3460';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#eee';
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], x + padding, y + padding + (i + 1) * lineH - 3);
  }
}
