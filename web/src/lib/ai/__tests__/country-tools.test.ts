import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { setWorkingCountry } from '../../store/working-country';
import { JURISDICTIONS, type Jurisdiction } from '../../codes/jurisdictions';
import { runGlobalSolve } from '../../engine/live-calc';
import { initSolver } from '../../engine/wasm-solver';
import { draftBuilding } from '../../pro/ai-building/draft';
import { outcomeFromToolCall } from '../capabilities/build-model';
import { toolDefinitions } from '../capabilities/registry';
import { projectAids } from '../project-aids';
import { placeGenerated } from '../generated-place';
import { knowledgeFor } from '../knowledge/alternatives';
import { steelBasis } from '../knowledge/project-basis';
import { seniorReview } from '../../review/senior-review';
import { COUNTRY_ACTIONS, COUNTRY_SITES, TOOL_CALLS } from './country-cases';

type Country = Jurisdiction['id'];
const COUNTRIES = JURISDICTIONS.map((j) => j.id);
const AT = '2026-12-25T00:00:00Z';

const open = (c: Country) => { uiStore.analysisMode = 'pro'; setWorkingCountry(c); modelStore.clear(); historyStore.clear(); resultsStore.clear(); };
const call = (name: string, input: Record<string, unknown>) => outcomeFromToolCall(name, { ...input, interpretation: 'x' }, undefined, true);

/** The project's combinations cut to as few as take in every load case: a shed with its site solves each on its own, for its braces only pull. */
function fewestCombinations(): void {
  const left = new Set(modelStore.model.combinations.flatMap((k) => k.factors.filter((f) => f.factor !== 0).map((f) => f.caseId)));
  for (const k of [...modelStore.model.combinations].sort((a, b) => b.factors.length - a.factors.length)) {
    const taken = k.factors.filter((f) => f.factor !== 0 && left.has(f.caseId));
    if (!taken.length) modelStore.removeCombination(k.id);
    for (const f of taken) left.delete(f.caseId);
  }
}

/** The draft on the canvas as the panel puts it there, and solved. */
async function solved(name: string, input: Record<string, unknown>): Promise<void> {
  const o = call(name, input);
  if (o?.kind === 'generated') placeGenerated(o.spec, AT);
  else if (o?.kind === 'building') draftBuilding(o.spec as never);
  else if (o?.kind === 'snapshot') modelStore.restore(o.snapshot as never);
  else throw new Error(`${name} answered ${o?.kind}`);
  expect(modelStore.elements.size, name).toBeGreaterThan(0);
  if (o.kind === 'generated') expect(o.changeSummary, name).toContain(String(modelStore.elements.size));
  const r = await runGlobalSolve();
  expect(r.ok, `${name}: ${(r as { error?: unknown }).error}`).toBe(true);
}

beforeAll(async () => { await initSolver(); }, 60_000);
afterAll(() => setWorkingCountry('AR'));

describe('a shed whose roof braces all go slack in one of its cases', () => {
  it('two bays long, under the crosswise earthquake alone, still solves', async () => {
    open('AR');
    const o = call('knowledge_brief', { kind: 'shed', span_m: 12, length_m: 10, clear_height_m: 5, site: COUNTRY_SITES.AR });
    if (o?.kind !== 'brief') throw new Error(`knowledge_brief answered ${o?.kind}`);
    placeGenerated(knowledgeFor(o.brief, steelBasis()!).alternatives[0]!.spec, AT);
    fewestCombinations();
    expect(modelStore.model.loadCases.some((k) => k.name === 'Seismic X')).toBe(true);
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
  }, 30_000);
});

describe('the AI in every country', () => {
  it('is offered the same tools whatever the codes', () => {
    const names = (c: Country) => { open(c); return toolDefinitions('3d', false, true, projectAids()).map((d) => d.name).sort(); };
    const home = names('AR');
    for (const c of COUNTRIES) expect(names(c), c).toEqual(home);
  });

  describe.each(COUNTRIES)('%s', (c) => {
    beforeEach(() => open(c));

    it.each(Object.keys(TOOL_CALLS))('%s builds a model that solves', async (name) => { await solved(name, TOOL_CALLS[name]!); }, 30_000);

    it.each(['shed', 'truss'])('the studied options of a %s are sized by the project\'s codes, and each builds and solves', async (kind) => {
      const o = call('knowledge_brief', { kind, span_m: 12, ...(kind === 'shed' ? { length_m: 15, clear_height_m: 5, site: COUNTRY_SITES[c] } : {}) });
      if (o?.kind !== 'brief') throw new Error(`knowledge_brief answered ${o?.kind}`);
      const { alternatives, basis } = knowledgeFor(o.brief, steelBasis()!);
      expect(alternatives.length).toBeGreaterThan(0);
      expect(!!basis?.startingPoint).toBe(c !== 'AR');
      placeGenerated(alternatives[0]!.spec, AT);
      expect(modelStore.model.combinations.length).toBeGreaterThan(0);
      fewestCombinations();
      const r = await runGlobalSolve();
      expect(r.ok, String((r as { error?: unknown }).error)).toBe(true);
      const lateral = (await seniorReview()).items.find((i) => i.key === 'lateral')!;
      expect(lateral.status).toBe(kind === 'shed' ? 'ok' : 'warn');
      const speed = COUNTRY_SITES[c].wind_speed_m_s;
      if (kind === 'shed' && speed && !['IN', 'BD', 'BO'].includes(c)) expect(lateral.detail).toContain(`wind V = ${speed} m/s`);
      if (kind === 'shed') expect(lateral.detail).toMatch(COUNTRY_ACTIONS[c].includes('E') ? /wind.*V0 = [\d.]+ kN/ : /^wind V = \d+ m\/s, \d+ cases$/);
    }, 30_000);

    it('a comparison of sheds is read with the site of its codes', () => {
      const o = call('compare_shed_options', { base: { ...TOOL_CALLS.create_shed, site: COUNTRY_SITES[c] }, options: [{ label: 'A', changes: {} }, { label: 'B', changes: { bay_m: 4 } }] });
      if (o?.kind !== 'compare') throw new Error(`compare answered ${o?.kind}`);
      for (const option of o.compare.options) expect(option.spec.site?.place).toBe(COUNTRY_SITES[c].place);
    });

    it('a building of a project with no concrete is drafted in one its concrete code reads', () => {
      const o = call('create_building', TOOL_CALLS.create_building!);
      draftBuilding((o as unknown as { spec: never }).spec);
      const used = new Set([...modelStore.elements.values()].map((e) => modelStore.materials.get(e.materialId)!.gradeId));
      const aci = ['CO', 'PE', 'MX', 'EC', 'BD', 'PK', 'CL', 'BO', 'ID'].includes(c);
      expect([...used]).toEqual([{ AR: 'cirsoc-h25', EU: 'en-c25', ES: 'en-c25', IT: 'en-c25', GB: 'en-c25', TR: 'en-c25', VN: 'tcvn-b25', BR: 'nbr-c25', IN: 'is-m25' }[c as string] ?? (aci || c === 'US' ? 'aci-4000' : '')]);
    });

    it('a bridge comes with a design code of its region', () => {
      const o = call('create_bridge', { spans_m: [20] });
      if (o?.kind !== 'bridge') throw new Error(`create_bridge answered ${o?.kind}`);
      expect(o.spec.code).toBe({ AR: 'cirsoc801', EU: 'eurocode', ES: 'eurocode', IT: 'eurocode', GB: 'eurocode', TR: 'eurocode' }[c as string] ?? 'aashto');
    });
  });
});
