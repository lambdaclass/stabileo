/**
 * A joint's design in words, for its report: each member with its profile, role and the way it
 * leaves the joint, each connection with what it joins and how each seam is made, and a sketch of
 * each section with its sizes.
 */
import type { RenderContext } from '../../report/memoria/render';
import type { FeSection } from '../../connection/fe/types';
import type { Connection, Fastening, WeldSpec } from '../connections';
import { directionOf, type JointStudy, type StudyMember } from '../study';
import { rootRadiusOf } from '../sections';

const isFastening = (v: unknown): v is Fastening => !!v && typeof v === 'object' && ((v as Fastening).by === 'bolts' || (v as Fastening).by === 'weld');
const isWeld = (v: unknown): v is WeldSpec => !!v && typeof v === 'object' && ((v as WeldSpec).type === 'fillet' || (v as WeldSpec).type === 'butt') && typeof (v as WeldSpec).leg === 'number';

/**
 * How a member's section is made, in words, and what the joint's model takes of it: a rolled
 * section's root radius into its walls, a cold-formed one's bends neglected where EN 1993-1-3
 * 5.1(3) lets them be (r ≤ 5t and r ≤ 0.10 bp), anything else with sharp corners.
 */
export function makeText(s: FeSection | null, tr: (key: string, params?: Record<string, string | number>) => string, fmt: (v: number, digits: number) => string): string {
  if (!s) return '';
  const mm = (v: number) => fmt(v * 1000, 1);
  if (s.make === 'rolled') return rootRadiusOf(s) ? tr('jointStudy.make.rolled', { r: mm(rootRadiusOf(s)) }) : tr('jointStudy.make.rolledNoRadius');
  if (s.make === 'coldFormed') {
    if (!s.bend || s.shape === 'flat' || s.shape === 'pipe') return tr('jointStudy.make.coldFormedRound');
    const t = 't' in s ? s.t : s.tf;
    const flat = Math.min(s.h, s.b) - 2 * (t + s.bend);
    return tr(s.bend <= 5 * t && s.bend <= 0.1 * flat ? 'jointStudy.make.coldFormed' : 'jointStudy.make.coldFormedCounts', { r: mm(s.bend), five: mm(5 * t), bp: mm(0.1 * flat) });
  }
  return tr('jointStudy.make.unknown');
}

export function describeMember(m: StudyMember, c: RenderContext): string[] {
  const dir = m.placed ?? { ...directionOf(m), roll: 0 };
  const notes = [
    makeText(m.section, c.tr, c.fmt),
    m.pinned ? c.tr('jointReport.member.pinned') : '',
    m.alone ? c.tr('jointReport.member.alone') : '',
    m.part ? c.tr('jointReport.member.part', { element: m.part.element }) : '',
  ].filter(Boolean).join('; ');
  return [m.name, m.profile ?? '—', c.tr(`jointStudy.role.${m.kind}`), c.tr('jointReport.member.direction', { azimuth: c.fmt(dir.azimuth, 1), elevation: c.fmt(dir.elevation, 1), roll: c.fmt(dir.roll ?? 0, 1) }), notes];
}

function weldText(w: WeldSpec, c: RenderContext): string {
  return w.type === 'butt' ? c.tr('jointReport.seam.butt') : c.tr('jointReport.seam.fillet', { leg: w.leg, sides: c.tr(w.sides === 'one' ? 'jointReport.weldSides.single' : 'jointReport.weldSides.double') });
}

function fasteningText(f: Fastening, c: RenderContext): string {
  return f.by === 'bolts' ? c.tr('jointReport.seam.bolts', { rows: f.rows, d: f.d, grade: f.grade }) : weldText(f, c);
}

/** The seams of a connection in words: each fastening and weld it states, the plate's thickness when it has one. */
export function connectionSummary(x: Connection, study: JointStudy, c: RenderContext): string[] {
  const name = (id: number) => study.members.find((m) => m.id === id)?.name ?? `#${id}`;
  const seams: string[] = [];
  const walk = (key: string, v: unknown) => {
    if (isFastening(v)) seams.push(`${c.tr(`jointReport.field.${key}`)}: ${fasteningText(v, c)}`);
    else if (isWeld(v)) seams.push(`${c.tr(`jointReport.field.${key}`)}: ${weldText(v, c)}`);
  };
  for (const [k, v] of Object.entries(x)) {
    if (k === 'members' && Array.isArray(v)) for (const w of v as { id: number; join: Fastening }[]) seams.push(`${name(w.id)}: ${fasteningText(w.join, c)}`);
    else walk(k, v);
  }
  const plate = (x as { plateT?: number; t?: number; thickness?: number }).plateT ?? (x as { t?: number }).t ?? (x as { thickness?: number }).thickness;
  if (typeof plate === 'number') seams.unshift(c.tr('jointReport.seam.plate', { t: plate }));
  return [name(x.member), x.kind === 'basePlate' ? c.tr('jointStudy.concrete') : name(x.to), c.tr(`jointStudy.kind.${x.kind}`), seams.join(' · ')];
}

/**
 * The outline of a section in millimetres, x across and y down from its top left corner: one
 * piece, as rolled or bent, with the root fillets of a rolled section (and the toe radii of an
 * angle, half the root one as EN 10056-1 has them) and the bends of a cold-formed tube; the hole
 * of a tube as a second ring.
 */
export function sectionOutline(s: FeSection): { outer: [number, number][]; inner?: [number, number][] } | null {
  const mm = (v: number) => v * 1000;
  const r = mm(rootRadiusOf(s));
  const pts: [number, number][] = [];
  const to = (x: number, y: number) => pts.push([x, y]);
  const arc = (cx: number, cy: number, radius: number, from: number, until: number, x: number, y: number, into = pts) => {
    if (!(radius > 0)) { into.push([x, y]); return; }
    for (let k = 0; k <= 8; k++) { const a = ((from + ((until - from) * k) / 8) * Math.PI) / 180; into.push([cx + radius * Math.cos(a), cy + radius * Math.sin(a)]); }
  };
  switch (s.shape) {
    case 'i': {
      const [h, b, tf, tw] = [mm(s.h), mm(s.b), mm(s.tf), mm(s.tw)], c = b / 2;
      to(0, 0); to(b, 0); to(b, tf);
      arc(c + tw / 2 + r, tf + r, r, -90, -180, c + tw / 2, tf);
      arc(c + tw / 2 + r, h - tf - r, r, 180, 90, c + tw / 2, h - tf);
      to(b, h - tf); to(b, h); to(0, h); to(0, h - tf);
      arc(c - tw / 2 - r, h - tf - r, r, 90, 0, c - tw / 2, h - tf);
      arc(c - tw / 2 - r, tf + r, r, 0, -90, c - tw / 2, tf);
      to(0, tf);
      return { outer: pts };
    }
    case 'channel': {
      const [h, b, tf, tw] = [mm(s.h), mm(s.b), mm(s.tf), mm(s.tw)];
      to(0, 0); to(b, 0); to(b, tf);
      arc(tw + r, tf + r, r, -90, -180, tw, tf);
      arc(tw + r, h - tf - r, r, 180, 90, tw, h - tf);
      to(b, h - tf); to(b, h); to(0, h);
      return { outer: pts };
    }
    case 'tee': {
      const [h, b, tf, tw] = [mm(s.h), mm(s.b), mm(s.tf), mm(s.tw)], c = b / 2;
      to(0, 0); to(b, 0); to(b, tf);
      arc(c + tw / 2 + r, tf + r, r, -90, -180, c + tw / 2, tf);
      to(c + tw / 2, h); to(c - tw / 2, h);
      arc(c - tw / 2 - r, tf + r, r, 0, -90, c - tw / 2, tf);
      to(0, tf);
      return { outer: pts };
    }
    case 'angle': {
      const [h, b, t] = [mm(s.h), mm(s.b), mm(s.t)], toe = r / 2;
      to(0, 0);
      arc(t - toe, toe, toe, -90, 0, t, 0);
      arc(t + r, h - t - r, r, 180, 90, t, h - t);
      arc(b - toe, h - t + toe, toe, -90, 0, b, h - t);
      to(b, h); to(0, h);
      return { outer: pts };
    }
    case 'box': {
      const [h, b, t] = [mm(s.h), mm(s.b), mm(s.t)], bend = s.make === 'coldFormed' && s.bend ? mm(s.bend) : 0;
      const ring = (x0: number, y0: number, x1: number, y1: number, radius: number) => {
        const out: [number, number][] = [];
        arc(x1 - radius, y0 + radius, radius, -90, 0, x1, y0, out);
        arc(x1 - radius, y1 - radius, radius, 0, 90, x1, y1, out);
        arc(x0 + radius, y1 - radius, radius, 90, 180, x0, y1, out);
        arc(x0 + radius, y0 + radius, radius, 180, 270, x0, y0, out);
        return out;
      };
      return { outer: ring(0, 0, b, h, bend ? bend + t : 0), inner: ring(t, t, b - t, h - t, bend) };
    }
    case 'flat': return { outer: [[0, 0], [mm(s.b), 0], [mm(s.b), mm(s.t)], [0, mm(s.t)]] };
    case 'pipe': return null;
  }
}

/** A sketch of a section with its depth, width, thicknesses and radii, in millimetres. */
export function sectionSvg(s: FeSection, mono = false): string {
  const mm = (v: number) => v * 1000;
  const h = s.shape === 'flat' ? mm(s.t) : mm(s.h), b = mm(s.b);
  const W = 150, H = 150, pad = 26;
  const k = Math.min((W - 2 * pad) / b, (H - 2 * pad) / h);
  const x0 = (W - b * k) / 2, y0 = (H - h * k) / 2;
  const f = (v: number) => (Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1));
  const ring = (pts: [number, number][]) => `M${pts.map(([x, y]) => `${(x0 + x * k).toFixed(2)} ${(y0 + y * k).toFixed(2)}`).join('L')}Z`;
  const outline = sectionOutline(s);
  let body = '';
  if (outline) body = `<path fill-rule="evenodd" d="${ring(outline.outer)}${outline.inner ? ring(outline.inner) : ''}"/>`;
  else {
    const cx = (x0 + (b / 2) * k).toFixed(2), cy = (y0 + (h / 2) * k).toFixed(2);
    body = `<circle cx="${cx}" cy="${cy}" r="${((b / 2) * k).toFixed(2)}"/><circle cx="${cx}" cy="${cy}" r="${((b / 2 - mm((s as { t: number }).t)) * k).toFixed(2)}" fill="#fff"/>`;
  }
  const radius = rootRadiusOf(s) ? ` · r ${f(mm(rootRadiusOf(s)))}` : s.make === 'coldFormed' && s.bend && s.shape === 'box' ? ` · ri ${f(mm(s.bend))}` : '';
  const t = (s.shape === 'angle' || s.shape === 'box' || s.shape === 'pipe' || s.shape === 'flat' ? `t ${f(mm(s.t))}` : `tf ${f(mm(s.tf))} · tw ${f(mm(s.tw))}`) + radius;
  const fill = mono ? '#bbb' : '#8fb4d9';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H + 14}" width="${W}" height="${H + 14}" font-family="Helvetica, Arial, sans-serif" font-size="9"><rect width="100%" height="100%" fill="#fff"/><g fill="${fill}" stroke="#222" stroke-width="0.6">${body}</g>`
    + `<text x="${W / 2}" y="${y0 - 6}" text-anchor="middle">b ${f(b)}</text><text x="${x0 - 6}" y="${H / 2}" text-anchor="middle" transform="rotate(-90 ${x0 - 6} ${H / 2})">${s.shape === 'flat' ? '' : `h ${f(h)}`}</text><text x="${W / 2}" y="${H + 8}" text-anchor="middle">${t}</text></svg>`;
}
