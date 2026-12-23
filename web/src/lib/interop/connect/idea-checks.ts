/**
 * IDEA StatiCa's checks of the connections Stabileo sent, as Stabileo Connect reads them from the
 * connection project after a CBFEM calculation (`connect/src/Stabileo.Connect.Idea/IdeaApi.cs`;
 * the C# classes are in `Stabileo.Connect.Protocol/IdeaChecks.cs`).
 */
export interface IdeaCheck { name: string; value: number; passed: boolean; skipped: boolean; message: string }
export interface IdeaConnectionCheck { name: string; node: string; passed: boolean; problem?: string; checks: IdeaCheck[] }
export interface IdeaCheckReport { schema: 'stabileo.idea.checks'; version: 1; file: string; project: string; connections: IdeaConnectionCheck[] }

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);

/** The report as sent, its malformed entries left out; null when it is not one. */
export function ideaCheckReport(d: unknown): IdeaCheckReport | null {
  const r = d as Record<string, unknown> | null;
  if (!r || typeof r !== 'object' || r.schema !== 'stabileo.idea.checks' || !Array.isArray(r.connections)) return null;
  const connections = r.connections.flatMap((c): IdeaConnectionCheck[] => {
    if (!c || typeof c !== 'object') return [];
    const o = c as Record<string, unknown>;
    const checks = (Array.isArray(o.checks) ? o.checks : []).flatMap((k): IdeaCheck[] => {
      if (!k || typeof k !== 'object') return [];
      const q = k as Record<string, unknown>;
      return str(q.name) ? [{ name: str(q.name), value: num(q.value), passed: q.passed === true, skipped: q.skipped === true, message: str(q.message) }] : [];
    });
    return [{ name: str(o.name), node: str(o.node), passed: o.passed === true, ...(str(o.problem) ? { problem: str(o.problem) } : {}), checks }];
  });
  return { schema: 'stabileo.idea.checks', version: 1, file: str(r.file), project: str(r.project), connections };
}

export type CheckStatus = 'ok' | 'fail' | 'none';

export interface CheckRow {
  name: string;
  /** The Stabileo node the connection stands at, when it is still in the model. */
  node: number | null;
  status: CheckStatus;
  /** The check that governs: the first that failed, else the highest utilisation in %. */
  governing: IdeaCheck | null;
  problem?: string;
}

/** Each connection's status and governing check, failing ones first, and the counts. */
export function checkRows(r: IdeaCheckReport, nodes: ReadonlySet<number>): { rows: CheckRow[]; ok: number; fail: number; none: number } {
  const rows = r.connections.map((c): CheckRow => {
    const id = /^\d+$/.test(c.node) ? Number(c.node) : NaN;
    const counted = c.checks.filter((k) => !k.skipped);
    const status: CheckStatus = c.problem || !counted.length ? 'none' : c.passed && counted.every((k) => k.passed) ? 'ok' : 'fail';
    const failing = counted.find((k) => !k.passed);
    const highest = counted.filter((k) => k.name.toLowerCase() !== 'analysis' && Number.isFinite(k.value)).sort((a, b) => b.value - a.value)[0];
    return { name: c.name, node: nodes.has(id) ? id : null, status, governing: failing ?? highest ?? null, ...(c.problem ? { problem: c.problem } : {}) };
  });
  const rank: Record<CheckStatus, number> = { fail: 0, none: 1, ok: 2 };
  rows.sort((a, b) => rank[a.status] - rank[b.status]);
  return { rows, ok: rows.filter((x) => x.status === 'ok').length, fail: rows.filter((x) => x.status === 'fail').length, none: rows.filter((x) => x.status === 'none').length };
}
