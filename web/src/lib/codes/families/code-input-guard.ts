import { msg, type EngineMessage } from '../message';

/** A field of a saved code input holding a value the code does not offer, from an older or hand-edited project. */
export function invalidField(rec: object, allowed: Readonly<Record<string, readonly unknown[] | ((v: unknown) => boolean)>>): EngineMessage | null {
  for (const [field, ok] of Object.entries(allowed)) {
    const v = (rec as Record<string, unknown>)[field];
    if (v === undefined) continue;
    if (typeof ok === 'function' ? !ok(v) : !ok.includes(v)) return msg('loadPlan.blocked.invalidCodeInput', { field, value: String(v) });
  }
  return null;
}
