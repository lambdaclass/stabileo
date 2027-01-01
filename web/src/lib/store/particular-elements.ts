/** The elements with a design of their own beside the members' (special floors, particular elements, fire, post-tensioning, stairs), each with its check rows, as the report, the sheets and the assistant read them. */
import { planAxis } from '../axes/plan-names';
import { headChecks, matChecks, pileChecks, specialPanels, type SpecialPanel, type SpecialTypology } from './special-floors';
import { ptPanels, stairChecks } from './stairs-pt';
import { fireChecks } from './fire';
import { corbelChecks, couplingChecks, openingChecks, specialElements } from './special-elements';
import { infillChecks, masonryWallChecks } from './masonry-infill';
import { masonryCode, readMasonry } from './masonry-sheets.svelte';
import { dowelChecks, hssJointChecks } from './special-connections';
import { tubeLoadChecks } from './tube-loads';
import type { MemoriaElement } from '../report/memoria/types';

type Tr = (key: string, params?: Record<string, string | number>) => string;
type N2 = (v: number) => string;

export function panelElements(tr: Tr, n2: N2, only: readonly SpecialTypology[] = ['waffle', 'hollowCore', 'composite'], panels: readonly SpecialPanel[] = specialPanels()): MemoriaElement[] {
  return panels.filter((p) => only.includes(p.typology)).map((p) => ({ id: `sp-${p.key}`, family: 'slab', name: `${p.name} (${tr(`physical.typ.${p.typology}`)})`, data: [[tr('memo.el.span'), `${n2(p.reading.span)} m (${planAxis(p.reading.dir)})`]], rows: p.rows, notes: [] }));
}

export function floorElements(tr: Tr, n2: N2): MemoriaElement[] {
  return [...panelElements(tr, n2), ...underFloorElements(tr)];
}

/** The floors' elements that are no slab panel: the column heads, the mat and the pile groups. */
export function underFloorElements(tr: Tr): MemoriaElement[] {
  const elements: MemoriaElement[] = [];
  for (const h of headChecks()) elements.push({ id: `hd-${h.nodeId}`, family: 'slab', name: `${tr('memo.el.node')} ${h.nodeId} — ${tr('memo.el.head')}`, data: [], rows: h.rows, notes: [] });
  const mt = matChecks();
  if (mt) elements.push({ id: 'mat', family: 'footing', name: tr('memo.el.mat'), data: [[tr('memo.el.nodes'), String(mt.nodes)]], rows: mt.rows, notes: [] });
  for (const p of pileChecks()) elements.push({ id: `pl-${p.footingId}`, family: 'footing', name: `${tr('memo.el.piles')} ${p.footingId}`, data: [], rows: p.rows, notes: [] });
  return elements;
}

export function particularElements(tr: Tr, n2: N2): MemoriaElement[] {
  const elements: MemoriaElement[] = [];
  for (const c of corbelChecks()) elements.push({ id: `cb-${c.entry.id}`, family: 'beam', name: `${tr('memo.el.corbel')} ${c.entry.name}`, data: c.vu !== null ? [['Vu', `${n2(c.vu)} kN`]] : [], rows: c.rows, notes: [] });
  for (const c of couplingChecks()) elements.push({ id: `cp-${c.elementId}`, family: 'beam', name: `${tr('memo.el.coupling')} ${c.elementId}`, data: [['ln/h', n2(c.h ? c.ln / c.h : 0)]], rows: c.rows, notes: [] });
  for (const c of openingChecks()) elements.push({ id: `op-${c.entry.id}`, family: 'beam', name: `${tr('memo.el.opening')} ${c.entry.elementId}`, data: [['x', `${n2(c.entry.x)} m`], ['lo × ho', `${n2(c.entry.lo)} × ${n2(c.entry.ho)} m`]], rows: c.rows, notes: [tr('sel.note.opening')] });
  const masonry = specialElements().masonrySheet ? readMasonry() : null;
  if (masonry?.kind === 'read') for (const d of masonry.sheet.designs) elements.push({ id: `ms-${d.wall.key}`, family: 'masonry', name: d.wall.name, data: [['L × H × t', `${n2(d.wall.L)} × ${n2(d.wall.h)} × ${n2(d.wall.t)} m`]], rows: d.rows, notes: [] });
  else {
    // The rows of `masonryWallChecks` are INPRES-CIRSOC 103's: no stand-in for another code's sheet.
    const awaits = masonry && masonry.kind !== 'none' && masonryCode() !== 'inpres-cirsoc-103-iii' ? tr(`masonrySheet.${masonry.kind}`) : null;
    for (const c of masonryWallChecks()) elements.push({ id: `ms-${c.key}`, family: 'masonry', name: c.name, data: [['L × H × t', `${n2(c.L)} × ${n2(c.H)} × ${n2(c.t)} m`]], rows: awaits ? [] : c.rows, notes: [], ...(awaits ? { heldBy: [awaits] } : {}) });
  }
  for (const c of infillChecks()) elements.push({ id: `in-${c.entry.id}`, family: 'masonry', name: `${tr('memo.el.infill')} ${c.entry.name}`, data: c.strut ? [['a', `${n2(c.strut.width)} m`]] : [], rows: c.rows, notes: [tr('sel.note.infill')] });
  for (const c of hssJointChecks()) elements.push({ id: `hj-${c.entry.id}`, family: 'connection', name: `${tr('memo.el.node')} ${c.entry.nodeId} (${c.joint ?? '—'})`, data: [], rows: c.rows, notes: [] });
  for (const c of tubeLoadChecks()) elements.push({ id: `tl-${c.entry.id}`, family: 'connection', name: `${tr('report.loadMember')} ${c.entry.elementId} — ${tr(`sel.tubeLoads.${c.entry.kind}`)}`, data: [['x', `${n2(c.entry.x)} m`]], rows: c.rows, notes: [tr('sel.note.tubeLoads')] });
  for (const c of dowelChecks()) elements.push({ id: `dw-${c.entry.id}`, family: 'connection', name: c.entry.name, data: [['n', String(c.entry.n)]], rows: c.rows, notes: [] });
  return elements;
}

export function fireElements(tr: Tr): MemoriaElement[] {
  const elements: MemoriaElement[] = [];
  for (const c of fireChecks()) elements.push({ id: `fi-${c.id}`, family: 'fire', name: c.name, data: c.data, rows: c.rows, notes: [tr(`fire.note.${c.family}`)] });
  return elements;
}

export function postTensionElements(tr: Tr, n2: N2): MemoriaElement[] {
  const elements: MemoriaElement[] = [];
  for (const p of ptPanels()) {
    const data: Array<[string, string]> = [[tr('memo.el.span'), `${n2(p.readings.x?.span ?? 0)} × ${n2(p.readings.y?.span ?? 0)} m`], [tr('memo.el.thickness'), `${n2(p.h)} m`]];
    for (const d of ['x', 'y'] as const) { const b = p.balance[d]; if (b) data.push([`wb ${d}`, `${n2(b.wb)} kN/m² (${Math.round((100 * b.wb) / b.wDead)} % wD)`]); }
    elements.push({ id: `pt-${p.key}`, family: 'slab', name: `${p.name} (${tr('physical.typ.postTensioned')})`, data, rows: p.rows, notes: [tr('pt.note')] });
  }
  return elements;
}

export function stairElements(tr: Tr, n2: N2): MemoriaElement[] {
  const elements: MemoriaElement[] = [];
  for (const s of stairChecks()) elements.push({ id: `st-${s.entry.id}`, family: 'slab', name: `${tr('memo.el.stair')} ${s.entry.name}`,
    data: [[tr('memo.el.span'), `${n2(s.design.geometry.span)} m`], [tr('memo.el.thickness'), `${n2(s.entry.waist)} m`], ['wu', `${n2(s.design.loads.wuFlight)} / ${n2(s.design.loads.wuLanding)} kN/m²`]],
    rows: s.rows, notes: [tr(s.entry.ends === 'simple' ? 'stair.note.simple' : 'stair.note.monolithic')] });
  return elements;
}
