import type { Load } from '../../store/model.svelte';
import type { ModelSnapshot } from '../../store/history.svelte';
import type { AxesChoice } from '../../axes/frame';
import { codeToModel, modelToCode, type CodeError } from './format';

const HEADER = /^\s*stabileo-model\b/;

/** The loads `ids` as model-code lines, with the frame line they are written in; no header, so pasted into Code alone it replaces nothing. */
export function loadsToCode(snap: ModelSnapshot, ids: ReadonlySet<number>, axes?: AxesChoice): string {
  const code = modelToCode({ ...snap, loads: snap.loads.filter((l) => ids.has(l.data.id as number)) }, axes);
  return code.split('\n').filter((line) => /^(frame|load) /.test(line)).join('\n');
}

export interface ModelIds { has(family: 'node' | 'member' | 'quad' | 'plate' | 'case', id: number): boolean }

export type LoadsFromCode = { ok: true; loads: Load[] } | { ok: false; errors: CodeError[] };

/** `load` lines, and a `frame` line, read against the model's own nodes, members, shells and cases. */
export function codeToLoads(text: string, model: ModelIds): LoadsFromCode {
  const lines = text.split('\n');
  const headed = lines.some((l) => HEADER.test(l));
  const offset = headed ? 0 : 1;
  const r = codeToModel(headed ? text : `stabileo-model 1\n${text}`, (fam, id) => model.has(fam as never, id));
  const errors: CodeError[] = [];
  lines.forEach((l, i) => {
    const kw = l.trim().split(/\s+/)[0] ?? '';
    if (kw && !kw.startsWith('#') && !['load', 'frame', 'stabileo-model'].includes(kw)) errors.push({ line: i + 1, message: `only load lines are added here, not "${kw}"` });
  });
  const byLine = (e: CodeError[]) => e.sort((a, b) => a.line - b.line);
  if (!r.snapshot) return { ok: false, errors: byLine([...r.errors.map((e) => ({ ...e, line: Math.max(1, e.line - offset) })), ...errors]) };
  const loads = (r.snapshot.loads ?? []) as unknown as Load[];
  for (const l of loads) {
    const caseId = (l.data as { caseId?: number }).caseId ?? 1;
    if (!model.has('case', caseId)) {
      const line = lines.findIndex((x) => new RegExp(`^\\s*load\\s+\\S+\\s+${l.data.id}\\b`).test(x)) + 1;
      errors.push({ line: Math.max(1, line), message: `case ${caseId} is not defined` });
    }
  }
  if (errors.length) return { ok: false, errors: byLine(errors) };
  if (!loads.length) return { ok: false, errors: [{ line: 1, message: 'no load lines' }] };
  return {
    ok: true,
    loads: loads.map((l) => {
      const { fromDef: _d, generatedBy: _g, ...data } = l.data as Load['data'] & { fromDef?: number; generatedBy?: string };
      return { type: l.type, data } as Load;
    }),
  };
}
