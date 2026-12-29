/**
 * The figures that colour the members by a result, "Member colour" and "Colour map": the colours
 * as they go on paper, and the key beside the structure that says what they mean. The plane view's
 * drawing and the projected 3D figures both use them.
 */
import { t } from '../i18n';
import { canvasTheme } from '../canvas/theme';
import { colourRampCss } from '../three/colour-ramp';
import type { axialPaintRange } from '../viewport/axial-paint';
import { memberMapName, memberMapText, type MemberMapKind } from '../viewport/member-map';
import { RAW_INK, cssOf, parseColor, type InkStyle } from './paper-ink';

type XY = { x: number; y: number };
export type AxialRange = ReturnType<typeof axialPaintRange>;

const NO_FORCE = '#8fa3b3';
/** Clear of the values written beside the outermost members. */
const KEY_GAP = 64;

function axialInks(style: InkStyle): { tension: string; compression: string; mixed: string } {
  if (style === 'bw') return { tension: `${RAW_INK}rgb(20,20,20)`, compression: `${RAW_INK}rgb(165,165,165)`, mixed: `${RAW_INK}rgb(95,95,95)` };
  const { tension, compression } = canvasTheme();
  const a = parseColor(tension)!, b = parseColor(compression)!;
  const mid = (x: number, y: number) => Math.round((x + y) / 2);
  return {
    tension: `${RAW_INK}${tension}`, compression: `${RAW_INK}${compression}`,
    mixed: `${RAW_INK}${cssOf({ r: mid(a.r, b.r), g: mid(a.g, b.g), b: mid(a.b, b.b), a: 1 })}`,
  };
}

export function axialFigureColour(range: AxialRange, style: InkStyle): string {
  const ink = axialInks(style);
  return range.peak === 0 ? NO_FORCE : range.mixed ? ink.mixed : range.tension > 0 ? ink.tension : ink.compression;
}

/** A colour map's colour on paper, 0 to 1 along the scale: a grey ramp in black and white, black past its top. */
export function mapFigureColour(norm: number, style: InkStyle): string {
  if (style !== 'bw') return `${RAW_INK}${colourRampCss(norm)}`;
  const g = norm > 1 ? 0 : Math.round(215 - 175 * Math.max(0, norm));
  return `${RAW_INK}rgb(${g},${g},${g})`;
}

function keyPlace(pts: Iterable<XY>): { x: number; y: number; x0: number; y0: number; y1: number } | null {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  return Number.isFinite(x0) ? { x: x1 + KEY_GAP, y: (y0 + y1) / 2, x0, y0, y1 } : null;
}

export function drawAxialKey(ctx: CanvasRenderingContext2D, pts: Iterable<XY>, style: InkStyle, mixed: boolean): void {
  const at = keyPlace(pts);
  if (!at) return;
  const ink = axialInks(style);
  const rows: Array<[string, string]> = [[ink.tension, t('viewport.tension')], [ink.compression, t('viewport.compression')]];
  if (mixed) rows.push([ink.mixed, `${t('viewport.tension')} / ${t('viewport.compression')}`]);
  ctx.save();
  ctx.font = '10.5px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  rows.forEach(([colour, name], i) => {
    const y = at.y + (i - (rows.length - 1) / 2) * 20;
    ctx.fillStyle = colour; ctx.fillRect(at.x, y - 6, 12, 12);
    ctx.fillStyle = '#c7d3dd'; ctx.fillText(name, at.x + 18, y);
  });
  ctx.restore();
}

const STEPS = 24;

/** The scale from nothing to `max`, in the value's own unit; past the top too when a member goes there. */
export function drawMapKey(ctx: CanvasRenderingContext2D, pts: Iterable<XY>, kind: MemberMapKind, max: number, over: boolean, style: InkStyle): void {
  const at = keyPlace(pts);
  if (!at || !(max > 1e-10)) return;
  const h = Math.max(120, Math.min(260, at.y1 - at.y0)), w = 14, top = at.y - h / 2;
  ctx.save();
  for (let k = 0; k < STEPS; k++) {
    ctx.fillStyle = mapFigureColour(1 - (k + 0.5) / STEPS, style);
    ctx.fillRect(at.x, top + (h * k) / STEPS, w, h / STEPS + 0.5);
  }
  ctx.strokeStyle = NO_FORCE; ctx.lineWidth = 0.8; ctx.strokeRect(at.x, top, w, h);
  ctx.font = '10.5px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  let head = top - 14;
  if (over) {
    ctx.fillStyle = mapFigureColour(2, style); ctx.fillRect(at.x, top - 16, w, 11);
    ctx.fillStyle = '#c7d3dd'; ctx.fillText(t('results.overScale'), at.x + w + 6, top - 11);
    head = top - 28;
  }
  ctx.fillStyle = '#c7d3dd';
  for (const f of [1, 0.5, 0]) ctx.fillText(memberMapText(kind, max * f), at.x + w + 6, top + h * (1 - f));
  ctx.fillText(memberMapName(kind), at.x, head);
  ctx.restore();
}

/** Why a map of stresses has no colours when the results are an envelope. */
export function drawMapWithheld(ctx: CanvasRenderingContext2D, pts: Iterable<XY>): void {
  const at = keyPlace(pts);
  if (!at) return;
  ctx.save();
  ctx.fillStyle = '#8fa3b3'; ctx.font = '10.5px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(t('colorMap.envelopeNoState'), at.x0, at.y1 + 44);
  ctx.restore();
}
