/**
 * The app's vector figures (`export/view-figure.ts` `toSvg`) drawn into the report's PDF. The SVG
 * those figures produce holds only straight-segment paths, filled or stroked, and text; colours
 * with alpha are laid over white, which is the page they are printed on.
 */
import type { Pdf } from './pdf';

type Rgb = [number, number, number];

const attr = (tag: string, name: string): string | null => {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return m ? m[1]! : null;
};

function colour(css: string | null, opacity: string | null): Rgb | null {
  if (!css || css === 'none') return null;
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(css) ?? null;
  let rgb: Rgb;
  let a = opacity === null ? 1 : Number(opacity);
  if (m) {
    rgb = [Number(m[1]) / 255, Number(m[2]) / 255, Number(m[3]) / 255];
    if (m[4] !== undefined) a *= Number(m[4]);
  } else {
    const h = /^#([0-9a-f]{6})$/i.exec(css);
    if (!h) return [0, 0, 0];
    const n = parseInt(h[1]!, 16);
    rgb = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  if (a < 0.003) return null;
  return rgb.map((c) => c * a + (1 - a)) as Rgb;
}

const unescape = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

/** The SVG's size in its own units. */
export function svgSize(svg: string): { width: number; height: number } {
  const m = /<svg[^>]*\swidth="([\d.]+)"[^>]*\sheight="([\d.]+)"/.exec(svg);
  return m ? { width: Number(m[1]), height: Number(m[2]) } : { width: 600, height: 400 };
}

/** Draws `svg` with its top left corner at (left, top) in PDF points, `scale` points per SVG unit. */
export function drawSvg(pdf: Pdf, svg: string, left: number, top: number, scale: number): void {
  const X = (x: number) => left + x * scale;
  const Y = (y: number) => top - y * scale;
  const n = (v: number) => (Math.round(v * 100) / 100).toString();
  for (const m of svg.matchAll(/<path\b[^>]*\/>|<text\b[^>]*>[\s\S]*?<\/text>/g)) {
    const tag = m[0];
    if (tag.startsWith('<path')) {
      const d = attr(tag, 'd');
      if (!d) continue;
      const ops: string[] = [];
      for (const sub of d.split('M').filter(Boolean)) {
        const closed = sub.includes('Z');
        const pts = sub.replace(/Z/g, '').split('L').map((p) => p.trim().split(/\s+/).map(Number)).filter((p) => p.length === 2 && p.every(Number.isFinite));
        if (!pts.length) continue;
        ops.push(`${n(X(pts[0]![0]!))} ${n(Y(pts[0]![1]!))} m`);
        for (const p of pts.slice(1)) ops.push(`${n(X(p[0]!))} ${n(Y(p[1]!))} l`);
        if (closed) ops.push('h');
      }
      if (!ops.length) continue;
      const fill = colour(attr(tag, 'fill'), attr(tag, 'fill-opacity'));
      const stroke = colour(attr(tag, 'stroke'), attr(tag, 'stroke-opacity'));
      if (fill) pdf.raw(`${fill.map(n).join(' ')} rg ${ops.join(' ')} f`);
      if (stroke) {
        const width = Number(attr(tag, 'stroke-width') ?? 1) * scale;
        const dash = attr(tag, 'stroke-dasharray');
        const cap = attr(tag, 'stroke-linecap') === 'round' ? 1 : attr(tag, 'stroke-linecap') === 'square' ? 2 : 0;
        const join = attr(tag, 'stroke-linejoin') === 'round' ? 1 : attr(tag, 'stroke-linejoin') === 'bevel' ? 2 : 0;
        const dashOp = dash ? `[${dash.split(',').map((v) => n(Number(v) * scale)).join(' ')}] 0 d` : '[] 0 d';
        pdf.raw(`${stroke.map(n).join(' ')} RG ${n(width)} w ${cap} J ${join} j ${dashOp} ${ops.join(' ')} S`);
      }
      continue;
    }
    const body = unescape(tag.replace(/^<text\b[^>]*>/, '').replace(/<\/text>$/, ''));
    if (!body.trim()) continue;
    const fill = colour(attr(tag, 'fill'), attr(tag, 'fill-opacity'));
    if (!fill) continue;
    const size = Number(attr(tag, 'font-size') ?? 10) * scale;
    const bold = attr(tag, 'font-weight') === 'bold';
    const anchor = attr(tag, 'text-anchor');
    const width = pdf.textWidth(body, size, bold);
    const shift = anchor === 'middle' ? -width / 2 : anchor === 'end' ? -width : 0;
    const tr = attr(tag, 'transform');
    const at = tr ? /translate\(([-\d.]+)\s+([-\d.]+)\)\s*rotate\(([-\d.]+)\)/.exec(tr) : null;
    if (at) {
      const a = (-Number(at[3]) * Math.PI) / 180;
      const dy = Number(attr(tag, 'y') ?? 0) * scale;
      const c = Math.cos(a), s = Math.sin(a);
      const ox = X(Number(at[1])) + shift * c + dy * s, oy = Y(Number(at[2])) + shift * s - dy * c;
      pdf.textAt(body, ox, oy, size, { bold, color: fill, angle: a });
    } else {
      pdf.textAt(body, X(Number(attr(tag, 'x') ?? 0)) + shift, Y(Number(attr(tag, 'y') ?? 0)), size, { bold, color: fill });
    }
  }
}

/** A figure across the text width, on a new page when it does not fit: the top of the page down. */
export function placeFigure(pdf: Pdf, svg: string | null, caption: string, maxHeight = 300): void {
  if (!svg) return;
  const { width, height } = svgSize(svg);
  const scale = Math.min(pdf.width / width, maxHeight / height, 1);
  const h = height * scale;
  pdf.need(h + 24);
  const left = pdf.margin + (pdf.width - width * scale) / 2;
  drawSvg(pdf, svg, left, pdf.y, scale);
  pdf.y -= h + 4;
  pdf.paragraph(caption, 8.5, { color: [0.4, 0.4, 0.45] });
}
