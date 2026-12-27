import { i18n, tp } from '../i18n';
import { modelStore } from '../store/model.svelte';
import { uiStore } from '../store/ui.svelte';
import { parseAction } from './capabilities/actions';
import type { ToolCall } from './conversation';

/**
 * What a tool's own values say it puts on the structure, by hand formulas that know nothing of
 * the generator: the load pushing down, the load pushing across, and for a cantilever the moment
 * at its root, kN and kN·m. It is the load the tool was told, not the request the person wrote:
 * a request misread into those values is not seen here. Null for a tool whose values do not give
 * a total: a model written member by member, an edit, a building.
 */
export interface InterpretedLoad { down: number; across: number | null; rootMoment: number | null }

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

export function interpretedLoad(call: ToolCall | null | undefined): InterpretedLoad | null {
  if (!call) return null;
  const { interpretation: _said, ...params } = call.input as Record<string, unknown>;
  let action;
  try { action = parseAction(call.name, params); } catch { return null; }
  if (!action) return null;
  switch (action.action) {
    case 'create_beam': return { down: -(num(action.params.q) * action.params.span + num(action.params.p_tip)), across: 0, rootMoment: null };
    case 'create_cantilever': {
      const L = action.params.length, q = num(action.params.q), p = num(action.params.p_tip);
      return { down: -(q * L + p), across: 0, rootMoment: Math.abs(q * L * L / 2 + p * L) };
    }
    case 'create_continuous_beam': return { down: -num(action.params.q) * action.params.spans.reduce((s, x) => s + x, 0), across: 0, rootMoment: null };
    case 'create_portal_frame': return { down: -num(action.params.q_beam) * action.params.width, across: num(action.params.h_lateral), rootMoment: null };
    case 'create_multi_story_frame': return { down: -num(action.params.q_beam) * action.params.n_bays * action.params.bay_width * action.params.n_floors, across: null, rootMoment: null };
    default: return null;
  }
}

/** The same quantities as the plane model solves them, its own weight left out; null when it does not solve. */
export interface SolvedLoad { up: number; across: number; rootMoment: number | null }

export function solvedLoad(): SolvedLoad | null {
  if (uiStore.is3DWorkspace || uiStore.analysisPlane2D === undefined) return null;
  let r;
  try { r = modelStore.solve(false, uiStore.drawPlane2D); } catch { return null; }
  if (!r || typeof r === 'string') return null;
  const reactions = r.reactions as Array<{ rx: number; rz: number; my: number }>;
  return {
    up: reactions.reduce((s, x) => s + x.rz, 0),
    across: reactions.reduce((s, x) => s + x.rx, 0),
    rootMoment: reactions.length === 1 ? Math.abs(reactions[0]!.my) : null,
  };
}

const ABS = 0.05, REL = 0.01;
const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(ABS, REL * Math.abs(b));

export interface LoadCheck { agrees: boolean; text: string }

const shown = (v: number) => (Math.round(v * 100) / 100).toLocaleString(i18n.locale, { maximumFractionDigits: 2, useGrouping: false });

/**
 * The interpreted load against what the model solves: reactions that carry it, or the figures
 * that differ. It says that the model carries the load its tool was told; it does not say the
 * model is right, and with a load that leaves no reaction to read it says nothing.
 */
export function checkedLoad(asked: InterpretedLoad | null, solved: SolvedLoad | null): LoadCheck | null {
  if (!asked || !solved) return null;
  if (Math.abs(asked.down) < ABS && Math.abs(asked.across ?? 0) < ABS) return null;
  const differs: string[] = [];
  if (!near(solved.up, asked.down)) differs.push(tp('ai.load.vertical', { solved: shown(solved.up), asked: shown(asked.down) }));
  if (asked.across !== null && !near(-solved.across, asked.across)) differs.push(tp('ai.load.across', { solved: shown(-solved.across), asked: shown(asked.across) }));
  if (asked.rootMoment !== null && solved.rootMoment !== null && !near(solved.rootMoment, asked.rootMoment)) differs.push(tp('ai.load.moment', { solved: shown(solved.rootMoment), asked: shown(asked.rootMoment) }));
  if (differs.length) return { agrees: false, text: tp('ai.load.differs', { what: differs.join('; ') }) };
  const parts = [tp('ai.load.down', { v: shown(asked.down) }), ...(asked.across ? [tp('ai.load.sideways', { v: shown(asked.across) })] : [])];
  return { agrees: true, text: tp('ai.load.agrees', { what: parts.join(', ') }) };
}
