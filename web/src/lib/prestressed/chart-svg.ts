/**
 * The workbench's diagrams along a girder as a standalone SVG, for the calculation report: series
 * of values at stations, limit lines across, axes with their ticks, and a legend. Print colours,
 * since a report is read on paper.
 */

export interface SvgSeries { label: string; ys: Array<number | null>; tone: 'a' | 'b' | 'c' | 'd'; dashed?: boolean }
export interface SvgLimit { label: string; y: number; tone: 'bad' | 'warn' | 'note' }

const TONE: Record<SvgSeries['tone'] | SvgLimit['tone'], string> = {
  a: '#1f5fbf', b: '#c2410c', c: '#15803d', d: '#555555', bad: '#b91c1c', warn: '#b45309', note: '#6b7280',
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2));

export function lineChartSvg(o: { title: string; unit: string; xs: number[]; series: SvgSeries[]; limits?: SvgLimit[]; marks?: number[] }): string {
  const W = 680, H = 220, L = 56, R = 12, T = 28, B = 40;
  const limits = o.limits ?? [];
  const ys = [...o.series.flatMap((s) => s.ys.filter((v): v is number => v !== null && Number.isFinite(v))), ...limits.map((l) => l.y), 0];
  let lo = Math.min(...ys), hi = Math.max(...ys);
  if (hi - lo < 1e-9) { hi += 1; lo -= 1; }
  const pad = (hi - lo) * 0.08;
  lo -= pad; hi += pad;
  const x0 = Math.min(...o.xs), x1 = Math.max(...o.xs, x0 + 1e-9);
  const X = (x: number) => L + ((x - x0) / (x1 - x0)) * (W - L - R);
  const Y = (y: number) => T + ((hi - y) / (hi - lo)) * (H - T - B);
  const span = hi - lo, step = 10 ** Math.floor(Math.log10(span / 3));
  const k = [1, 2, 5, 10].find((m) => span / (m * step) <= 5) ?? 10;
  const ticks: number[] = [];
  for (let v = Math.ceil(lo / (k * step)) * k * step; v <= hi; v += k * step) ticks.push(Math.abs(v) < 1e-12 ? 0 : v);
  const xTicks = Array.from({ length: 6 }, (_, i) => x0 + ((x1 - x0) * i) / 5);
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Helvetica, Arial, sans-serif">`);
  out.push(`<rect width="${W}" height="${H}" fill="#ffffff"/>`);
  out.push(`<text x="${L}" y="16" font-size="12" font-weight="600" fill="#111">${esc(o.title)} <tspan font-weight="400" fill="#555">(${esc(o.unit)})</tspan></text>`);
  for (const v of ticks) {
    out.push(`<line x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="${v === 0 ? '#999' : '#e5e5e5'}" stroke-width="${v === 0 ? 0.8 : 0.5}"/>`);
    out.push(`<text x="${L - 4}" y="${(Y(v) + 3).toFixed(1)}" font-size="9" text-anchor="end" fill="#555">${fmt(v)}</text>`);
  }
  for (const x of xTicks) out.push(`<text x="${X(x).toFixed(1)}" y="${H - B + 12}" font-size="9" text-anchor="middle" fill="#555">${fmt(x)}</text>`);
  out.push(`<text x="${W - R}" y="${H - B + 24}" font-size="9" text-anchor="end" fill="#555">s (m)</text>`);
  for (const m of o.marks ?? []) if (m >= x0 && m <= x1) out.push(`<line x1="${X(m).toFixed(1)}" x2="${X(m).toFixed(1)}" y1="${T}" y2="${H - B}" stroke="#999" stroke-dasharray="2 3" stroke-width="0.7"/>`);
  for (const l of limits) out.push(`<line x1="${L}" x2="${W - R}" y1="${Y(l.y).toFixed(1)}" y2="${Y(l.y).toFixed(1)}" stroke="${TONE[l.tone]}" stroke-dasharray="6 3" stroke-width="1"/>`);
  for (const s of o.series) {
    let d = '', pen = false;
    s.ys.forEach((y, i) => {
      if (y === null || !Number.isFinite(y)) { pen = false; return; }
      d += `${pen ? 'L' : 'M'}${X(o.xs[i]!).toFixed(1)},${Y(y).toFixed(1)}`;
      pen = true;
    });
    if (d) out.push(`<path d="${d}" fill="none" stroke="${TONE[s.tone]}" stroke-width="1.6"${s.dashed ? ' stroke-dasharray="5 3"' : ''}/>`);
  }
  out.push(`<rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="none" stroke="#bbb" stroke-width="0.6"/>`);
  let lx = L;
  const ly = H - 6;
  for (const item of [...o.series.map((s) => ({ label: s.label, color: TONE[s.tone], dash: !!s.dashed })), ...limits.map((l) => ({ label: l.label, color: TONE[l.tone], dash: true }))]) {
    out.push(`<line x1="${lx}" x2="${lx + 16}" y1="${ly - 3}" y2="${ly - 3}" stroke="${item.color}" stroke-width="1.6"${item.dash ? ' stroke-dasharray="4 2"' : ''}/>`);
    out.push(`<text x="${lx + 20}" y="${ly}" font-size="9" fill="#333">${esc(item.label)}</text>`);
    lx += 26 + item.label.length * 5.2;
  }
  out.push('</svg>');
  return out.join('');
}

export const svgDataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
