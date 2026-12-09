/**
 * A joint's design in words, for its report: each member with its profile, role and the way it
 * leaves the joint, each connection with what it joins and how each seam is made, and a sketch of
 * each section with its sizes.
 */
import type { RenderContext } from '../../report/memoria/render';
import type { FeSection } from '../../connection/fe/types';
import type { Connection, Fastening, WeldSpec } from '../connections';
import { directionOf, type JointStudy, type StudyMember } from '../study';

const isFastening = (v: unknown): v is Fastening => !!v && typeof v === 'object' && ((v as Fastening).by === 'bolts' || (v as Fastening).by === 'weld');
const isWeld = (v: unknown): v is WeldSpec => !!v && typeof v === 'object' && ((v as WeldSpec).type === 'fillet' || (v as WeldSpec).type === 'butt') && typeof (v as WeldSpec).leg === 'number';

export function describeMember(m: StudyMember, c: RenderContext): string[] {
  const dir = m.placed ?? { ...directionOf(m), roll: 0 };
  const notes = [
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

/** A sketch of a section with its depth, width and thicknesses, in millimetres. */
export function sectionSvg(s: FeSection, mono = false): string {
  const mm = (v: number) => v * 1000;
  const h = s.shape === 'flat' ? mm(s.t) : mm(s.h), b = mm(s.b);
  const W = 150, H = 150, pad = 26;
  const k = Math.min((W - 2 * pad) / b, (H - 2 * pad) / h);
  const x0 = (W - b * k) / 2, y0 = (H - h * k) / 2;
  const R = (x: number, y: number, w: number, hh: number) => `<rect x="${(x0 + x * k).toFixed(2)}" y="${(y0 + y * k).toFixed(2)}" width="${(w * k).toFixed(2)}" height="${(hh * k).toFixed(2)}"/>`;
  let body = '';
  const f = (v: number) => (Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1));
  switch (s.shape) {
    case 'i': body = R(0, 0, b, mm(s.tf)) + R(0, h - mm(s.tf), b, mm(s.tf)) + R((b - mm(s.tw)) / 2, mm(s.tf), mm(s.tw), h - 2 * mm(s.tf)); break;
    case 'channel': body = R(0, 0, b, mm(s.tf)) + R(0, h - mm(s.tf), b, mm(s.tf)) + R(0, mm(s.tf), mm(s.tw), h - 2 * mm(s.tf)); break;
    case 'tee': body = R(0, 0, b, mm(s.tf)) + R((b - mm(s.tw)) / 2, mm(s.tf), mm(s.tw), h - mm(s.tf)); break;
    case 'angle': body = R(0, 0, mm(s.t), h) + R(0, h - mm(s.t), b, mm(s.t)); break;
    case 'box': body = R(0, 0, b, h) + `<rect x="${(x0 + mm(s.t) * k).toFixed(2)}" y="${(y0 + mm(s.t) * k).toFixed(2)}" width="${((b - 2 * mm(s.t)) * k).toFixed(2)}" height="${((h - 2 * mm(s.t)) * k).toFixed(2)}" fill="#fff"/>`; break;
    case 'flat': body = R(0, 0, b, h); break;
    case 'pipe': {
      const cx = (x0 + (b / 2) * k).toFixed(2), cy = (y0 + (h / 2) * k).toFixed(2);
      body = `<circle cx="${cx}" cy="${cy}" r="${((b / 2) * k).toFixed(2)}"/><circle cx="${cx}" cy="${cy}" r="${((b / 2 - mm(s.t)) * k).toFixed(2)}" fill="#fff"/>`;
      break;
    }
  }
  const t = s.shape === 'angle' || s.shape === 'box' || s.shape === 'pipe' ? `t ${f(mm(s.t))}` : s.shape === 'flat' ? `t ${f(mm(s.t))}` : `tf ${f(mm(s.tf))} · tw ${f(mm(s.tw))}`;
  const fill = mono ? '#bbb' : '#8fb4d9';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H + 14}" width="${W}" height="${H + 14}" font-family="Helvetica, Arial, sans-serif" font-size="9"><rect width="100%" height="100%" fill="#fff"/><g fill="${fill}" stroke="#222" stroke-width="0.6">${body}</g>`
    + `<text x="${W / 2}" y="${y0 - 6}" text-anchor="middle">b ${f(b)}</text><text x="${x0 - 6}" y="${H / 2}" text-anchor="middle" transform="rotate(-90 ${x0 - 6} ${H / 2})">${s.shape === 'flat' ? '' : `h ${f(h)}`}</text><text x="${W / 2}" y="${H + 8}" text-anchor="middle">${t}</text></svg>`;
}
