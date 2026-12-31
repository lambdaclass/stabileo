import { vi } from 'vitest';
import { buildModel } from '../../browser-provider';
import { answers, CREDS, type Block } from '../../__tests__/provider-replay';
import { COMPARE_TOOL } from '../compare';
import type { ToolDef } from '../registry';

export type Schema = Record<string, unknown>;
export const baseIn = (tools: readonly ToolDef[]): Schema => (tools.find((x) => x.name === COMPARE_TOOL)!.input_schema.properties as { base: Schema }).base;

export const COMPARISON = {
  base: {
    span_m: 24, bay_m: 6, frames: 6, clear_height_m: 7, columns: { kind: 'lattice' }, purlins: true, eave_beams: true, fixed_base: true,
    truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 2, end_depth_m: 1, panels_per_half: 8, chords: 'continuous', web_ends: 'pinned' },
    bracing: { walls: true, roof: true, between_trusses: true, bays: 'end' }, dead_load: 0.3, live_load: 0.5, steel_grade: 'F-24',
  },
  options: [{ label: 'Pratt', changes: {} }, { label: 'Warren', changes: { truss: { web: 'warren' } } }],
};

/** Asks which truss is lighter, answered with `replies`: what came of it, and the instructions and the comparison's base of each call. */
export async function sentFor(replies: Block[][]) {
  answers(replies);
  const outcome = await buildModel(CREDS, 'which truss is lighter?', 'en', '3d', undefined, undefined, undefined, undefined, undefined, { pro: true });
  const calls = vi.mocked(fetch).mock.calls.map(([, init]) => JSON.parse(String(init!.body)) as { system: string | Array<{ text: string }>; tools: ToolDef[] });
  return Object.assign(calls.map((c) => ({ system: typeof c.system === 'string' ? c.system : c.system.map((x) => x.text).join(''), base: baseIn(c.tools), tools: c.tools })), { outcome });
}
