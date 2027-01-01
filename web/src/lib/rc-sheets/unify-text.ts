import { planAxis } from '../axes/plan-names';
import type { Fmt } from './format';
import { groupsLabel, meshLabel, stirrupsLabel } from './bars';
import type { LineAdopted } from './beam-line';
import { columnLabel, tieLabel } from './column-row';
import { meshText } from './footing-mesh';
import type { FootingAdopted } from './footing-types';
import type { BarGroup, ColumnAdopted, SlabAdopted } from './types';
import { barsKey, type UnifyType } from './unify';

const extras = (list: readonly BarGroup[]): string => list.flatMap((g, i) => (g.count ? [`${i + 1}: ${groupsLabel([g])}`] : [])).join(' · ');

/** An arrangement in parts, each named by an i18n key or its symbol; one with nothing in it is left out. */
export function typeParts(x: Pick<UnifyType, 'family' | 'adopted'>, fmt: Fmt): Array<{ label: string; text: string }> {
  const parts = (() => {
    switch (x.family) {
      case 'column': {
        const a = x.adopted as ColumnAdopted;
        return [{ label: 'rcSheets.unify.bars', text: columnLabel(a) }, { label: 'rcSheets.col.ties', text: tieLabel(a, fmt) }];
      }
      case 'line': {
        const a = x.adopted as LineAdopted;
        return [
          { label: 'rcSheets.line.runBottom', text: groupsLabel([a.bottom]) }, { label: 'rcSheets.line.runTop', text: groupsLabel([a.top]) },
          { label: 'rcSheets.line.supports', text: extras(a.supportTop) }, { label: 'rcSheets.unify.spans', text: extras(a.spanBottom) },
          { label: 'rcSheets.col.stirrups', text: [...new Set((a.stirrups ?? []).map(stirrupsLabel))].join(' · ') },
        ];
      }
      case 'slab': {
        const a = x.adopted as SlabAdopted;
        return (['bottomX', 'bottomY', 'topX', 'topY'] as const).map((f) => ({ label: `rcSheets.face.${f}`, text: meshLabel(a[f]) }));
      }
      case 'footing': {
        const a = x.adopted as FootingAdopted;
        return [{ label: 'B × L × h (m)', text: [a.B, a.L, a.h].map((v) => fmt(v, 2)).join(' × ') }, { label: planAxis('x'), text: meshText(a.x) }, { label: planAxis('y'), text: meshText(a.y) }];
      }
    }
  })();
  return parts.filter((p) => p.text);
}

export interface SharedType { family: UnifyType['family']; adopted: UnifyType['adopted']; names: string[]; levels: string[] }

/** The arrangements more than one member takes, once for all the storeys where the same members take it. */
export function sharedTypes(types: readonly UnifyType[]): SharedType[] {
  const out = new Map<string, SharedType>();
  for (const x of types) {
    if (x.items.length < 2) continue;
    const names = x.items.map((it) => it.name).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    const key = JSON.stringify([x.family, barsKey(x.adopted), names, x.level === undefined ? x.set : '']);
    const same = out.get(key);
    if (!same) out.set(key, { family: x.family, adopted: x.adopted, names, levels: x.level === undefined ? [] : [x.level] });
    else if (x.level !== undefined && !same.levels.includes(x.level)) same.levels.push(x.level);
  }
  return [...out.values()];
}
