import { t, tp, tpn, i18n } from '../i18n';
import { modelStore } from '../store/model.svelte';
import { alternatives, lineAlternatives, lineResizeHint, notVerified, resizeHints, rowElements, rowNeeds, sizeText, type Alternative, type ResizeHint } from '../store/rc-sheets-resize';
import type { SheetRow, SheetRows } from '../store/rc-sheets.svelte';
import { decimalFor, makeFmt } from '../rc-sheets/format';
import { lineRowStatus, type LineLayout } from '../rc-sheets/beam-line';
import { onlyOverlaps } from '../rc-sheets/footing-overlaps';
import { readLine, readRow, shortName } from '../rc-sheets/governing';
import { SHEET_CODES, type CheckLine } from '../rc-sheets/types';
import type { BeamRow } from '../rc-sheets/beam-row';
import { UNDERUSED, type SeniorItem } from './senior-review';

export interface StepsDone { done: number; total: number }
interface Read { row: SheetRow | LineLayout; spans: BeamRow[]; family: SheetRow['family']; name: string }

const NAMES_SHOWN = 6, REASONS_SHOWN = 3, WORST_SHOWN = 8;

function readRows(rows: SheetRows): Read[] {
  const named = (r: { name: string; level?: string | undefined }) => (r.level ? `${r.name} (${r.level})` : r.name);
  return [
    ...rows.line.map((row): Read => ({ row, spans: rows.beam.filter((b) => b.demand.line?.group === row.group), family: 'beam', name: named(row) })),
    ...[...rows.column, ...rows.wall, ...rows.slab, ...rows.punching, ...rows.footing, ...rows.stair].map((row): Read => ({ row, spans: [], family: row.family, name: named(row) })),
  ];
}

const statusOf = (r: Read) => ('spanAdopted' in r.row ? lineRowStatus(r.row, r.spans) : r.row.status);
const overlaps = (r: Read) => !('spanAdopted' in r.row) && r.row.family === 'footing' && r.row.status === 'fail' && onlyOverlaps(r.row);
/** The checks that stand on their own in a row the sheets cannot assess whole: a base in a code with no footing design, a joint whose punching is not supported. */
const STAND_ALONE = new Set(['footBearing', 'footContact', 'footBetweenLines', 'punchingIntegrity', 'punchingStirrups'].map((k) => `rcSheets.v.${k}`));
const CODE_OUT = 'rcSheets.v.footCodeOut';
/** What a row fails all the same where the sheets cannot assess it whole, for it has no status or its code designs no footings. */
function failsAlone(r: Read): readonly CheckLine[] {
  const failed = r.row.verifications.filter((v) => !v.ok);
  if (statusOf(r) === 'none') return failed.filter((v) => STAND_ALONE.has(v.label));
  return failed.some((v) => v.label === CODE_OUT) ? failed.filter((v) => v.label !== CODE_OUT) : [];
}
const list = (names: readonly string[]) => `${names.slice(0, NAMES_SHOWN).join(', ')}${names.length > NAMES_SHOWN ? ` +${names.length - NAMES_SHOWN}` : ''}`;

function about(reads: readonly Read[]): Pick<SeniorItem, 'elementIds' | 'plateIds' | 'shellIds'> {
  const members = new Set<number>(), plates = new Set<number>(), shells = new Set<number>();
  for (const r of reads) {
    const e = rowElements(r.row);
    for (const id of e.members) members.add(id);
    for (const id of e.plates) {
      plates.add(id);
      const m = modelStore.model.groups.get(id)?.members;
      for (const s of [...(m?.quads ?? []), ...(m?.plates ?? [])]) shells.add(s);
    }
  }
  return { ...(members.size ? { elementIds: [...members] } : {}), ...(plates.size ? { plateIds: [...plates], shellIds: [...shells] } : {}) };
}

function why(r: Read): string[] {
  const alone = failsAlone(r);
  const lines: readonly CheckLine[] = alone.length ? alone : [...r.row.verifications, ...r.spans.flatMap((s) => s.verifications)];
  return [...new Set(lines.filter((v) => !v.ok).sort((a, b) => (b.ratio ?? 0) - (a.ratio ?? 0)).map((v) => t(v.label)))].slice(0, REASONS_SHOWN);
}

const size = (row: Read['row'], v: readonly number[]) => sizeText(row, v, (x) => makeFmt(decimalFor(i18n.locale))(x * 100, 0));
const mpa = (x: number) => makeFmt(decimalFor(i18n.locale))(x, 0);

function altText(row: Read['row'], a: Alternative): string {
  if (a.kind === 'section') return tp(`rcSheets.alt.section.${a.what}`, { to: size(row, a.to), from: size(row, a.from) });
  if (a.kind === 'concrete') return tp('rcSheets.alt.concrete', { name: a.name, to: mpa(a.to), from: mpa(a.from) });
  if (a.kind === 'ties') return tp('rcSheets.alt.ties', { to: `Ø${a.to}`, from: a.from.map((d) => `Ø${d}`).join(', ') });
  return t(`rcSheets.alt.footing.${a.what}`);
}

const smallerText = (row: Read['row'], h: ResizeHint) => tp(`rcSheets.resize.${h.direction}.${h.what}`, { to: size(row, h.to!), from: size(row, h.from) });

function grouped(reads: ReadonlyArray<{ r: Read; said: string }>): Array<{ family: Read['family']; reads: Read[]; said: string }> {
  const by = new Map<string, { family: Read['family']; reads: Read[]; said: string }>();
  for (const { r, said } of reads) {
    const key = `${r.family}|${said}`, g = by.get(key);
    if (g) g.reads.push(r); else by.set(key, { family: r.family, reads: [r], said });
  }
  return [...by.values()];
}

/** `partly`: the failing rows the sheets do not assess whole, so both a failure and something left unread. */
function sorted(rows: SheetRows): { all: Read[]; unread: Read[]; failing: Read[]; partly: Read[] } {
  const all = readRows(rows);
  const partly = all.filter((r) => failsAlone(r).length > 0);
  const unread = all.filter((r) => !partly.includes(r) && (statusOf(r) === 'none' || (notVerified(r.row, r.spans) && rowNeeds(r.row, r.spans))));
  return { all, unread, partly, failing: all.filter((r) => partly.includes(r) || (!unread.includes(r) && notVerified(r.row, r.spans))) };
}

/** What the concrete sheets say of the model, in numbers: how many elements verify, fail or could not be checked, and the most loaded ones. */
export function concreteFacts(rows: SheetRows): Record<string, unknown> {
  const { all, unread, failing } = sorted(rows), overlapping = all.filter(overlaps).length;
  const left = (rows.left ?? []).reduce((n, l) => n + l.members, 0);
  const worst = all.filter((r) => !unread.includes(r)).flatMap((r) => {
    const { ratio, governs } = 'spanAdopted' in r.row ? readLine(r.row, r.spans) : readRow(r.row);
    return ratio === null ? [] : [{ element: r.name, family: t(`rcSheets.family.${r.family}`), ratio: Math.round(ratio * 100) / 100, governs: governs ? t(shortName(governs.check.label)) : null }];
  }).sort((a, b) => b.ratio - a.ratio).slice(0, WORST_SHOWN);
  return {
    code: SHEET_CODES[rows.code as keyof typeof SHEET_CODES]?.name ?? rows.code, elements: all.length,
    verify: all.length - unread.length - failing.length - overlapping, fail: failing.length, ...(overlapping ? { overlap: overlapping } : {}), notVerified: unread.length, ...(left ? { membersLeftOut: left } : {}), worst,
  };
}

/**
 * What the concrete sheets say of the model, as review items: the rows no reinforcement makes
 * verify, each with the sizes it verifies with (found by designing it again, one row a step), those
 * with bars set by hand that do not verify, what could not be read, and the ones far under capacity.
 */
export function* concreteReviewSteps(rows: SheetRows): Generator<StepsDone, SeniorItem[]> {
  const { all, unread, failing, partly } = sorted(rows), out: SeniorItem[] = [];
  const overlapping = all.filter(overlaps);
  const whole = failing.filter((r) => !partly.includes(r));
  const byHand = whole.filter((r) => 'isAdopted' in r.row && r.row.isAdopted && r.family !== 'punching');
  const without = whole.filter((r) => !byHand.includes(r));

  const found: Array<{ r: Read; said: string }> = [];
  for (const [k, r] of without.entries()) {
    yield { done: k, total: without.length };
    const alts = 'spanAdopted' in r.row ? lineAlternatives(r.row, r.spans) : alternatives(r.row);
    found.push({ r, said: alts.length ? alts.map((a) => altText(r.row, a)).join(' ') : t('review.rc.noSize') });
  }
  for (const [k, g] of grouped(found).entries()) {
    out.push({
      key: `concrete-fails-${k}`, status: 'fail', title: tpn('review.rc.fails', g.reads.length, { family: t(`rcSheets.family.${g.family}`), list: list(g.reads.map((r) => r.name)) }),
      detail: [[...new Set(g.reads.flatMap(why))].slice(0, REASONS_SHOWN).join(', '), g.said].filter(Boolean).join('. '), why: t('review.rc.failsWhy'), ...about(g.reads),
    });
  }
  // Neither other bars nor a larger section is said to help: what fails is the soil, the plot or a detail.
  for (const [k, g] of grouped(partly.map((r) => ({ r, said: why(r).join(', ') }))).entries()) {
    out.push({ key: `concrete-partly-${k}`, status: 'fail', title: `${t(`rcSheets.family.${g.family}`)}: ${list(g.reads.map((r) => r.name))}. ${t('rcSheets.status.fail')}`, detail: g.said, ...about(g.reads) });
  }
  if (byHand.length) out.push({ key: 'concrete-by-hand', status: 'fail', title: tp('review.rc.byHand', { list: list(byHand.map((r) => r.name)) }), detail: [...new Set(byHand.flatMap(why))].slice(0, REASONS_SHOWN).join(', '), why: t('review.rc.byHandWhy'), ...about(byHand) });
  if (overlapping.length) out.push({ key: 'concrete-overlap', status: 'warn', title: tp('review.rc.overlap', { list: list(overlapping.map((r) => r.name)) }), ...about(overlapping) });

  const reasons = new Map<string, Read[]>();
  for (const r of all.filter((x) => unread.includes(x) || partly.includes(x))) { const need = rowNeeds(r.row, r.spans) ?? 'rcSheets.status.none'; reasons.set(need, [...(reasons.get(need) ?? []), r]); }
  for (const [need, reads] of reasons) out.push({ key: `concrete-unread-${need.split('.').at(-1)}`, status: 'pending', title: tp('review.rc.unread', { list: list(reads.map((r) => r.name)) }), detail: t(need), ...about(reads) });
  const left = (rows.left ?? []).reduce((n, l) => n + l.members, 0);
  if (left) out.push({ key: 'concrete-left-out', status: 'pending', title: tpn('rcSheets.leftOut.summary', left) });

  const checked = all.length - unread.length - partly.length, open = failing.length + overlapping.length + unread.length + left, code = SHEET_CODES[rows.code as keyof typeof SHEET_CODES]?.name ?? rows.code;
  if (checked) {
    const coverage = tp('review.rc.coverage', { checked, total: all.length + (rows.left?.length ?? 0) });
    out.push(open ? { key: 'concrete-coverage', status: 'info', title: coverage } : { key: 'concrete-ok', status: 'ok', title: tp('review.rc.ok', { code }), detail: `${coverage} · ${t('rcSheets.testingNotice')}` });
  }
  const light = lightRows(all);
  if (light.length) out.push({ key: 'concrete-light', status: 'info', title: tp('review.rc.light', { list: list(light.map((r) => r.name)) }), why: t('review.rc.lightWhy'), ...about(light) });
  return out;
}

/** How much of its strength a row that verifies uses, its minimum bars and depths apart; null where that says nothing of its size. */
function strengthUse({ row }: Read): number | null {
  if ('spanAdopted' in row) return row.flexuralUtilization ?? null;
  if (row.family === 'column') return Math.max(row.checks.ratio, row.checks.shearX, row.checks.shearY);
  return row.family === 'wall' ? row.utilization : null;
}

/** Rows that verify far under their strength; a column only when it is so on every storey it has that section on. */
function lightRows(all: readonly Read[]): Read[] {
  const under = (r: Read) => { const s = statusOf(r), use = strengthUse(r); return (s === 'ok' || s === 'warn') && use !== null && use < UNDERUSED; };
  const stack = (r: Read) => (!('spanAdopted' in r.row) && r.row.family === 'column' ? `${r.row.name}|${r.row.demand.b}|${r.row.demand.h}` : null);
  const used = new Set(all.filter((r) => !under(r)).map(stack));
  return all.filter((r) => under(r) && !(stack(r) !== null && used.has(stack(r))));
}

/** The smaller sizes the rows far under capacity still verify with, as findings for the AI to apply. */
export function* smallerSizesSteps(rows: SheetRows): Generator<StepsDone, SeniorItem[]> {
  const light = lightRows(readRows(rows)), found: Array<{ r: Read; said: string }> = [];
  for (const [k, r] of light.entries()) {
    yield { done: k, total: light.length };
    const hints = 'spanAdopted' in r.row ? [lineResizeHint(r.spans)] : resizeHints(r.row);
    const smaller = hints.find((h) => h?.direction === 'shrink' && h.to);
    if (smaller) found.push({ r, said: smallerText(r.row, smaller) });
  }
  return grouped(found).map((g, k) => ({ key: `concrete-smaller-${k}`, status: 'info', title: `${t(`rcSheets.family.${g.family}`)}: ${list(g.reads.map((r) => r.name))}`, detail: g.said, ...about(g.reads) }));
}
