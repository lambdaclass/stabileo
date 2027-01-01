/** What the concrete sheets have to say beside their rows, for the panel and the workspace alike. */
import type { LeftOut } from './coverage';
import type { CoverShortfall, CoverWords } from './covers-notice';
import { coversNotice } from './covers-notice';
import { decimalFor, makeFmt } from './format';
import type { SheetNotice } from '../store/sheet-notices.svelte';

export interface RcNoticeInput {
  words: CoverWords;
  covers: readonly CoverShortfall[];
  applyCovers: () => void;
  seismic: 'recommend' | 'withoutLoads' | null;
  /** E.060's chapter 21 is worded apart from the ACI family's 18. */
  seismicTexts: '' | '21' | '103';
  setSeismic: (on: boolean) => void;
  left: readonly LeftOut[];
  /** What the rows were read from, when it is not the design combinations. */
  basis?: string;
  wallsNoMesh?: number;
  /** Nobody chose the concrete code, and what the regulations state is not what the sheets design to. */
  codeUnsettled?: { stated: string; used: string; keep: () => void };
}

export function testingNotice(t: (key: string) => string): SheetNotice {
  return { id: 'testing', tone: 'info', text: t('rcSheets.testingNotice'), once: true };
}

const KINDS = ['beam', 'column', 'brace', 'slab', 'wall'];

/** Members out for the same reason, one line for all: their names without the storey, and the storeys. */
function together(list: readonly LeftOut[], w: CoverWords): Array<{ of: LeftOut; at: { name: string; level: string } }> {
  const groups = new Map<string, { of: LeftOut; names: Set<string>; levels: Set<string> }>();
  list.forEach((x, i) => {
    const shared = x.reason !== 'notPhysical' && x.reason !== 'torsion' && x.reason !== 'fcAssumed';
    const key = shared ? `${x.reason}|${x.kind ?? ''}` : `#${i}`, g = groups.get(key) ?? { of: x, names: new Set<string>(), levels: new Set<string>() };
    const name = x.name ?? '';
    g.names.add(shared && x.level && name.endsWith(` · ${x.level}`) ? name.slice(0, -x.level.length - 3) : name);
    g.levels.add(x.level ?? '—');
    groups.set(key, g);
  });
  const all = new Intl.ListFormat(w.locale, { type: 'conjunction' });
  return [...groups.values()].map((g) => ({ of: g.of, at: { name: all.format(g.names), level: [...g.levels].join(', ') } }));
}

function leftOutLine({ of: x, at }: { of: LeftOut; at: { name: string; level: string } }, w: CoverWords): string {
  const fmt = makeFmt(decimalFor(w.locale));
  if (x.reason === 'notPhysical') return w.tpn(`rcSheets.leftOut.notPhysical.${x.kind === 'shell' ? 'shells' : 'bars'}`, x.members);
  if (x.reason === 'torsion') return w.tp(x.limit === undefined ? 'rcSheets.leftOut.torsionUnchecked' : 'rcSheets.leftOut.torsion', { ...at, tu: fmt(x.tu ?? 0, 1), limit: fmt(x.limit ?? 0, 1) });
  if (x.reason === 'fcAssumed') return w.tp('rcSheets.leftOut.fcAssumed', { ...at, fc: fmt(x.fc ?? 0, 0) });
  return w.tp(`rcSheets.leftOut.${x.reason}`, { ...at, kind: w.t(`rcSheets.leftOut.kindName.${KINDS.includes(x.kind ?? '') ? x.kind : 'other'}`) });
}

function leftOutNotices(left: readonly LeftOut[], w: CoverWords): SheetNotice[] {
  const of = (id: string, list: readonly LeftOut[], text: () => string, note?: string): SheetNotice[] =>
    (list.length ? [{ id, tone: 'warning', text: text(), lines: together(list, w).map((g) => ({ text: leftOutLine(g, w), data: { 'data-reason': g.of.reason } })), ...(note ? { note } : {}) }] : []);
  const out = left.filter((x) => x.reason !== 'torsion' && x.reason !== 'fcAssumed'), torsion = left.filter((x) => x.reason === 'torsion'), assumed = left.filter((x) => x.reason === 'fcAssumed');
  return [
    ...of('leftOut', out, () => w.tpn('rcSheets.leftOut.summary', out.reduce((n, x) => n + x.members, 0)), w.t('rcSheets.leftOut.note')),
    ...of('torsion', torsion, () => w.tpn('rcSheets.leftOut.torsionSummary', torsion.length)),
    ...of('fcAssumed', assumed, () => w.tpn('rcSheets.leftOut.fcSummary', assumed.length)),
  ];
}

export function rcSheetNotices(i: RcNoticeInput): SheetNotice[] {
  const { t, tp, tpn } = i.words, out: SheetNotice[] = [];
  if (i.codeUnsettled) {
    const { keep, ...codes } = i.codeUnsettled;
    out.push({ id: 'codeUnsettled', tone: 'warning', text: tp('rcSheets.codeUnsettled.text', codes), note: tp('rcSheets.codeUnsettled.note', codes), action: { id: 'rc-code-keep', label: tp('rcSheets.codeUnsettled.button', codes), run: keep } });
  }
  if (i.covers.length) {
    const c = coversNotice(i.covers, i.words);
    out.push({
      id: 'covers', tone: 'warning', text: tpn('rcSheets.coversNotice.title', i.covers.length),
      lines: c.items.map((text, k) => ({ text, data: { 'data-kind': i.covers[k]!.kind, 'data-origin': i.covers[k]!.origin, 'data-target': String(i.covers[k]!.target) } })),
      note: `${c.consequence} ${c.change} ${c.undo}`, action: { id: 'rc-covers-apply', label: c.button, run: i.applyCovers },
    });
  }
  if (i.basis) out.push({ id: 'basis', tone: 'warning', text: t(`rcSheets.basis.${i.basis}`) });
  out.push(...leftOutNotices(i.left, i.words));
  if (i.wallsNoMesh) out.push({ id: 'wallsNoMesh', tone: 'warning', text: tpn('rcSheets.wallsNoMesh', i.wallsNoMesh) });
  if (i.seismic) {
    const on = i.seismic === 'recommend';
    out.push({
      id: 'seismic', tone: on ? 'warning' : 'info', text: t(`rcSheets.seismicAdvice.${i.seismic}${i.seismicTexts}`),
      action: { id: 'rc-seismic-advice-apply', label: t(`rcSheets.seismicAdvice.${i.seismic}Button`), run: () => i.setSeismic(on) },
    });
  }
  out.push(testingNotice(t));
  return out;
}
