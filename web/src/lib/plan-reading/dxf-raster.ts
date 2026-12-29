import { plainContext } from '../theme/ink';
import type { Pt } from './types';

export interface PlanRaster {
  image: { mediaType: 'image/jpeg'; data: string };
  width: number;
  height: number;
  /** A point of the picture, pixels from its top left, in the drawing's own units. */
  toSheet: (p: Pt) => Pt;
  toPx: (p: Pt) => Pt;
}

const PAD_PX = 24;

/**
 * A drawing's line work as a picture the AI can read, black on white whatever the theme, its long
 * side `longSide` pixels. Null where there is no canvas to draw on.
 */
export function rasterLines(lines: readonly number[], longSide = 1800): PlanRaster | null {
  if (typeof document === 'undefined' || lines.length < 4) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i + 1 < lines.length; i += 2) {
    minX = Math.min(minX, lines[i]!); maxX = Math.max(maxX, lines[i]!);
    minY = Math.min(minY, lines[i + 1]!); maxY = Math.max(maxY, lines[i + 1]!);
  }
  const span = Math.max(maxX - minX, maxY - minY);
  if (!(span > 0)) return null;
  const s = (longSide - 2 * PAD_PX) / span;
  const width = Math.max(1, Math.round((maxX - minX) * s + 2 * PAD_PX));
  const height = Math.max(1, Math.round((maxY - minY) * s + 2 * PAD_PX));
  const toPx = ([x, y]: Pt): Pt => [PAD_PX + (x - minX) * s, PAD_PX + (maxY - y) * s];
  const toSheet = ([px, py]: Pt): Pt => [minX + (px - PAD_PX) / s, maxY - (py - PAD_PX) / s];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = plainContext(canvas);
  if (!ctx) return null;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = 'black';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i + 3 < lines.length; i += 4) {
    const a = toPx([lines[i]!, lines[i + 1]!]), b = toPx([lines[i + 2]!, lines[i + 3]!]);
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
  }
  ctx.stroke();
  const url = canvas.toDataURL('image/jpeg', 0.85);
  return { image: { mediaType: 'image/jpeg', data: url.slice(url.indexOf(',') + 1) }, width, height, toSheet, toPx };
}
