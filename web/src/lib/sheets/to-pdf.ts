/**
 * A sheet as a vector PDF, written directly: paths for the geometry and text a reader can search
 * and copy, in every language of the app (`pdf-text.ts`). One page per sheet, sized to its format; units are points
 * (1 mm = 72/25,4 pt). No dependency: the file is a handful of objects and one content stream each.
 */
import { dimensionGeometry, type Primitive } from './primitives';
import { aciRgb, layerDef, type LayerStyle } from './layers';
import { PdfText, pdfDocString, type GlyphPainter } from './pdf-text';

const PT = 72 / 25.4;
const f = (n: number) => (Math.round(n * 1000) / 1000).toString();

function pageContent(ps: readonly Primitive[], layerOf: LayerStyle, writer: PdfText): string {
  const out: string[] = ['1 J 1 j'];
  const stroke = (layer: string) => {
    const d = layerOf(layer), [r, g, b] = aciRgb(d.color);
    out.push(`${f(r / 255)} ${f(g / 255)} ${f(b / 255)} RG ${f(r / 255)} ${f(g / 255)} ${f(b / 255)} rg ${f(d.weight * PT)} w ${d.dashed ? '[3 2] 0 d' : '[] 0 d'}`);
  };
  const M = (x: number, y: number) => `${f(x * PT)} ${f(y * PT)}`;
  const text = (layer: string, x: number, y: number, s: string, h: number, rot = 0, align: 'left' | 'center' | 'right' = 'left') => {
    stroke(layer);
    const shown = writer.show(s, f(h * PT)), w = shown.width * h, dx = align === 'center' ? -w / 2 : align === 'right' ? -w : 0;
    const a = (rot * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a);
    const tx = x + dx * c, ty = y + dx * sn;
    out.push(`BT ${f(c)} ${f(sn)} ${f(-sn)} ${f(c)} ${f(tx * PT)} ${f(ty * PT)} Tm ${shown.ops} ET`);
  };
  for (const p of ps) {
    switch (p.kind) {
      case 'line': stroke(p.layer); out.push(`${M(p.a.x, p.a.y)} m ${M(p.b.x, p.b.y)} l S`); break;
      case 'polyline': {
        if (p.points.length < 2) break;
        stroke(p.layer);
        out.push(p.points.map((q, i) => `${M(q.x, q.y)} ${i ? 'l' : 'm'}`).join(' ') + (p.closed ? ' h' : '') + (p.fill ? ' f' : ' S'));
        break;
      }
      case 'circle': {
        stroke(p.layer);
        const k = 0.5523 * p.r, { x, y } = p.c;
        out.push(`${M(x + p.r, y)} m ${M(x + p.r, y + k)} ${M(x + k, y + p.r)} ${M(x, y + p.r)} c ${M(x - k, y + p.r)} ${M(x - p.r, y + k)} ${M(x - p.r, y)} c ${M(x - p.r, y - k)} ${M(x - k, y - p.r)} ${M(x, y - p.r)} c ${M(x + k, y - p.r)} ${M(x + p.r, y - k)} ${M(x + p.r, y)} c ${p.fill ? 'f' : 'S'}`);
        break;
      }
      case 'arc': {
        stroke(p.layer);
        const n = 16, a0 = (p.start * Math.PI) / 180, a1 = (p.end * Math.PI) / 180, span = a1 > a0 ? a1 - a0 : a1 - a0 + 2 * Math.PI;
        out.push(Array.from({ length: n + 1 }, (_, k) => { const t = a0 + (span * k) / n; return `${M(p.c.x + p.r * Math.cos(t), p.c.y + p.r * Math.sin(t))} ${k ? 'l' : 'm'}`; }).join(' ') + ' S');
        break;
      }
      case 'text': text(p.layer, p.at.x, p.at.y, p.text, p.height, p.rotation ?? 0, p.align ?? 'left'); break;
      case 'dimension': {
        const g = dimensionGeometry(p);
        stroke(p.layer);
        for (const [a, b] of [...g.ext, g.line]) out.push(`${M(a.x, a.y)} m ${M(b.x, b.y)} l S`);
        for (const e of g.line) out.push(`${M(e.x - 0.8, e.y - 0.8)} m ${M(e.x + 0.8, e.y + 0.8)} l S`);
        text(p.layer, g.textAt.x, g.textAt.y, p.text ?? `${Math.round(g.length)}`, p.height ?? 2.5, g.angle, 'center');
        break;
      }
    }
  }
  return out.join('\n');
}

/** A JPEG on a page, mm from its lower left, drawn under the primitives. */
export interface PdfImage { jpeg: Uint8Array; width: number; height: number; x: number; y: number; w: number; h: number }
const latin = (bytes: Uint8Array): string => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return s; };

/** A PDF of one or more pages, each `[widthMm, heightMm, primitives]`; with a title for the reader. */
export function sheetsToPdf(pages: ReadonlyArray<{ width: number; height: number; primitives: readonly Primitive[]; images?: readonly PdfImage[] }>, title = '', layerOf: LayerStyle = layerDef, paint?: GlyphPainter): Uint8Array {
  const objs: string[] = [];
  const add = (s: string) => { objs.push(s); return objs.length; };
  const writer = new PdfText(paint);
  const contents = pages.map((p) => pageContent(p.primitives, layerOf, writer));
  const fonts = writer.fonts(add);
  const pictures = __PUBLIC_FEATURES__.buildingModes ? pages.map((p) => (p.images ?? []).map((i) => ({ i, n: add(`<< /Type /XObject /Subtype /Image /Width ${i.width} /Height ${i.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${i.jpeg.length} >>\nstream\n${latin(i.jpeg)}\nendstream`) }))) : [];
  const pagesId = objs.length + pages.length * 2 + 1;
  const kids = pages.map((p, i) => {
    if (__PUBLIC_FEATURES__.buildingModes && pictures[i]?.length) {
      const drawn = `${pictures[i]!.map(({ i: { w, h, x, y }, n }) => `q ${[w, 0, 0, h, x, y].map((v) => f(v * PT)).join(' ')} cm /I${n} Do Q`).join('\n')}\n${contents[i]}`, c = add(`<< /Length ${drawn.length} >>\nstream\n${drawn}\nendstream`);
      return add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${f(p.width * PT)} ${f(p.height * PT)}] /Resources << /Font ${fonts} /XObject << ${pictures[i]!.map(({ n }) => `/I${n} ${n} 0 R`).join(' ')} >> >> /Contents ${c} 0 R >>`);
    }
    const c = add(`<< /Length ${contents[i]!.length} >>\nstream\n${contents[i]}\nendstream`);
    return add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${f(p.width * PT)} ${f(p.height * PT)}] /Resources << /Font ${fonts} >> /Contents ${c} 0 R >>`);
  });
  const pagesObj = add(`<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`);
  if (pagesObj !== pagesId) throw new Error('pdf object numbering');
  const info = add(`<< /Title ${pdfDocString(title)} /Producer (Stabileo) >>`);
  const catalog = add(`<< /Type /Catalog /Pages ${pagesObj} 0 R >>`);
  let body = '%PDF-1.4\n%âãÏÓ\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(body.length); body += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = body.length;
  body += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  body += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const out = new Uint8Array(body.length);
  for (let i = 0; i < body.length; i++) out[i] = body.charCodeAt(i) & 0xff;
  return out;
}
