export type FindingLevel = 'approximated' | 'skipped' | 'blocking';
export type PlaceKind = 'line' | 'member' | 'shell' | 'node' | 'load' | 'row';

export interface Finding {
  level: FindingLevel;
  /** A stable code (`staad.unknownCommand`), translated by the dialog with `params`. */
  code: string;
  params?: Record<string, string | number>;
  /** Where in the source: a line of a text file by default, or the item `atKind` names. */
  at?: string;
  atKind?: PlaceKind;
  /** The source text the finding is about, verbatim. */
  source?: string;
}

export interface ExchangeReport {
  format: string;
  findings: Finding[];
  counts: { nodes: number; members: number; shells: number; supports: number; loadCases: number; loads: number; combinations: number };
}

export class Findings {
  readonly list: Finding[] = [];

  add(level: FindingLevel, code: string, params?: Finding['params'], at?: string, source?: string, atKind?: PlaceKind): void {
    this.list.push({ level, code, ...(params ? { params } : {}), ...(at ? { at } : {}), ...(atKind && at ? { atKind } : {}), ...(source ? { source } : {}) });
  }

  /** A finding about named items (members, plates, loads) rather than lines of the source. */
  on(level: FindingLevel, code: string, kind: PlaceKind, at: string, params?: Finding['params']): void {
    this.add(level, code, params, at, undefined, kind);
  }

  approximated(code: string, params?: Finding['params'], at?: string, source?: string): void { this.add('approximated', code, params, at, source); }
  skipped(code: string, params?: Finding['params'], at?: string, source?: string): void { this.add('skipped', code, params, at, source); }
  blocking(code: string, params?: Finding['params'], at?: string, source?: string): void { this.add('blocking', code, params, at, source); }

  get blocked(): boolean { return this.list.some((f) => f.level === 'blocking'); }
}

export function countsOf(m: { nodes: unknown[]; members: unknown[]; shells: unknown[]; supports: unknown[]; loadCases: unknown[]; loads: unknown[]; combinations: unknown[] }): ExchangeReport['counts'] {
  return {
    nodes: m.nodes.length, members: m.members.length, shells: m.shells.length, supports: m.supports.length,
    loadCases: m.loadCases.length, loads: m.loads.length, combinations: m.combinations.length,
  };
}

/** Findings with the same code and level, folded into one with the places listed, so a thousand skipped lines read as one entry. */
export function groupFindings(findings: readonly Finding[]): Array<Finding & { count: number; places: string[] }> {
  const groups = new Map<string, Finding & { count: number; places: string[] }>();
  for (const f of findings) {
    const key = `${f.level}|${f.code}|${f.atKind ?? 'line'}|${JSON.stringify(f.params ?? {})}`;
    const g = groups.get(key);
    if (g) { g.count++; if (f.at) g.places.push(f.at); }
    else groups.set(key, { ...f, count: 1, places: f.at ? [f.at] : [] });
  }
  const rank: Record<FindingLevel, number> = { blocking: 0, skipped: 1, approximated: 2 };
  return [...groups.values()].sort((a, b) => rank[a.level] - rank[b.level]);
}
