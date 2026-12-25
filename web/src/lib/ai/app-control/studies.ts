import type { LoadSource } from '../../engine/advanced-load-source';
import { t, tp } from '../../i18n';
import { modelStore, uiStore } from '../../store';
import { PRO_ANALYSES, proAnalyses, type ProAnalysis } from '../../store/pro-analyses.svelte';
import { runStudy, type StudySettings } from '../../store/study-runs';
import { int, type Kind, list, num, object, oneOf, text } from '../capabilities/changes/kinds';
import { MEMBERS_OF, membersWhere } from './where';
import type { AppCommand, CommandEnd } from './types';

const LOADS = text('all (every load of the model, the default), or a load case or combination by name');
const HORIZONTAL = oneOf('X', 'Y');
const above0 = (doc: string): Kind<number> => num(doc, { above: 0 });

interface Study { says: string; takes: Readonly<Record<string, Kind>> }
/** What each analysis is asked with; what is left out stays as the panel has it. */
export const STUDIES: Readonly<Record<ProAnalysis, Study>> = {
  modal: { says: 'natural periods, mode shapes and mass participation', takes: { modes: int('how many modes; left out, as many as move 90 % of the mass', 1) } },
  timeHistory: {
    says: 'response in time to a ground motion',
    takes: { source: oneOf('sine', 'spectrum'), direction: oneOf('x', 'y', 'z'), amplitudeG: above0('of a sine, g'), frequencyHz: above0('of a sine'), durationS: above0('s'), dt: above0('s'), damping: num('ratio', { min: 0, max: 1 }) },
  },
  harmonic: { says: 'steady response over a range of frequencies, for machines and vibration', takes: { node: int('where it is read', 1), direction: oneOf('X', 'Y', 'Z'), fromHz: above0('Hz'), toHz: above0('Hz'), damping: num('ratio', { min: 0, max: 1 }) } },
  buckling: { says: 'critical load factors and buckling shapes', takes: { loads: LOADS, modes: int('how many', 1) } },
  secondOrder: { says: 'P-Δ, or large displacements', takes: { loads: LOADS, method: oneOf('pdelta', 'corotational'), imperfection: above0('out of plumb, a ratio such as 0.005'), direction: HORIZONTAL } },
  pushover: { says: 'nonlinear push to collapse with plastic hinges, for steel', takes: { loads: LOADS, pattern: oneOf('loads', 'uniform', 'triangular', 'modal'), direction: HORIZONTAL, maxHinges: int('hinges', 1) } },
  staged: { says: 'construction in stages, each adding members and loads', takes: { stages: list(object({ name: text(), where: MEMBERS_OF, cases: list(text('load case name')) }, ['name', 'where']), { min: 1 }) } },
  influenceLines: { says: 'influence line of a force or a reaction', takes: { response: oneOf('moment', 'shear', 'axial', 'reaction'), member: int('member id', 1), position: num('along the member, 0 to 1', { min: 0, max: 1 }), node: int('support node, for a reaction', 1) } },
  movingLoads: {
    says: 'envelope of a vehicle or a crane along a path of members',
    takes: { path: MEMBERS_OF, vehicle: text('by name, such as AASHTO HL-93'), axles: list(object({ offset: num('m from the first axle', { min: 0 }), weight: above0('kN') }, ['offset', 'weight']), { min: 1 }), dynamicFactor: above0('impact') },
  },
};

const refuse = (list: string[]): CommandEnd => ({ ok: false, error: tp('ai.app.choices', { list: list.join(', ') }) });
const named = <T extends { id: number; name: string }>(rows: readonly T[], name: string): T | undefined => rows.find((r) => r.name.toLowerCase() === name.toLowerCase() || String(r.id) === name);

export function loadSourceNamed(name: string): LoadSource | null {
  if (name.toLowerCase() === 'all') return 'all';
  const combo = named(modelStore.combinations, name), kase = named(modelStore.loadCases, name);
  return combo ? `combo:${combo.id}` : kase ? `case:${kase.id}` : null;
}

/** The names and the places the assistant gives, as the panel's own ids. */
function asPanel(s: StudySettings): StudySettings | CommandEnd {
  const out: Record<string, unknown> = { ...s };
  if (s.loads !== undefined) {
    const source = loadSourceNamed(s.loads as string);
    if (!source) return refuse(['all', ...modelStore.combinations.map((c) => c.name), ...modelStore.loadCases.map((c) => c.name)]);
    out.loads = source;
  }
  if (s.member !== undefined && !modelStore.elements.has(s.member as number)) return { ok: false, error: t('ai.app.nothingThere') };
  if (s.node !== undefined && !modelStore.nodes.has(s.node as number)) return { ok: false, error: t('ai.app.nothingThere') };
  if (s.path !== undefined) {
    out.path = membersWhere(s.path);
    if (!(out.path as number[]).length) return { ok: false, error: t('ai.app.nothingThere') };
  }
  if (s.stages !== undefined) {
    const stages = [];
    for (const g of s.stages as Array<{ name: string; where: unknown; cases?: string[] }>) {
      const cases = (g.cases ?? []).map((c) => named(modelStore.loadCases, c)?.id);
      if (cases.includes(undefined)) return refuse(modelStore.loadCases.map((c) => c.name));
      const members = membersWhere(g.where);
      if (!members.length) return { ok: false, error: t('ai.app.nothingThere') };
      stages.push({ name: g.name, members, cases });
    }
    out.stages = stages;
  }
  return out;
}

const isEnd = (v: StudySettings | CommandEnd): v is CommandEnd => 'ok' in v;

export async function runProStudy(a: ProAnalysis, settings: StudySettings): Promise<CommandEnd> {
  const asked = asPanel(settings);
  if (isEnd(asked)) return asked;
  uiStore.rightDrawerOpen = true;
  proAnalyses.open(a);
  return (await runStudy(a, asked)) ?? { ok: false, error: t('ai.app.noPanel') };
}

export const studyCommands = (): AppCommand[] => PRO_ANALYSES.map((a) => ({
  id: a, label: t(`proAnalysis.${a}`), says: STUDIES[a].says, takes: STUDIES[a].takes, onModel: true, run: (s) => runProStudy(a, s),
}));
