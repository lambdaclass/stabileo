import { afterEach, expect, it, vi } from 'vitest';
import { designRunStore } from '../../store/design-run.svelte';
import { detailingStore } from '../../store/detailing.svelte';
import { verificationStore } from '../../store/verification.svelte';
import { designFamiliesWithWorkerYields, familyOf, ready } from './design-families-fixture';

afterEach(() => { vi.restoreAllMocks(); });

const families = ['column', 'beam'] as const;

function runFamilies(entry: 'sync' | 'worker', maxRunMs?: number) {
  return entry === 'sync'
    ? designRunStore.designFamilies(families, { maxRunMs })
    : designFamiliesWithWorkerYields([...families], { maxRunMs });
}

function designLastOfEachFamily() {
  expect(designRunStore.computeDemands().ok).toBe(true);
  const last = (type: string) => [...verificationStore.contexts.values()].filter(ctx => ctx.elementType === type).at(-1)!.elementId;
  const prior = designRunStore.autoDesign([last('column'), last('beam')], { deferDetailing: true });
  expect(prior.ok).toBe(true);
  for (const f of families) expect([...prior.outcomes!.keys()].some(id => verificationStore.contextFor(id)?.elementType === f)).toBe(true);
}

it.each(['sync', 'worker'] as const)('%s designs both frame families when the run is not cut short', async (entry) => {
  await ready('rc-qa-diagnostic');
  vi.spyOn(performance, 'now').mockImplementation(() => 0);
  const full = await runFamilies(entry);
  expect(full.ok).toBe(true);
  for (const f of families) expect(familyOf(full, f).processed).toBeGreaterThan(0);
  expect(familyOf(full, 'column').designed).toBeGreaterThan(0);
});

it.each(['sync', 'worker'] as const)('known wrong result: #1927 — %s reports only pieces reached in this frame invocation', async (entry) => {
  await ready('rc-qa-diagnostic');
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => ++now);
  designLastOfEachFamily();
  const detail = vi.spyOn(detailingStore, 'generate');
  const empty = await runFamilies(entry, 0);
  expect(verificationStore.runSummary?.aborted).toBe(true);
  expect(empty.ok).toBe(false);
  for (const f of families) expect(familyOf(empty, f)).toMatchObject({
    state: 'failed', processed: 0, designed: 0, refused: 0, notModelled: 0, errorKey: 'design.cmd.truncated',
  });
  expect(detail).not.toHaveBeenCalled();
});

it.each(['sync', 'worker'] as const)('known wrong result: #1927 — %s reports only the pieces a partial frame invocation reached', async (entry) => {
  await ready('rc-qa-diagnostic');
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  designLastOfEachFamily();
  const detail = vi.spyOn(detailingStore, 'generate');
  const adapter = designRunStore.currentAdapter()!;
  const verify = adapter.verify.bind(adapter);
  vi.spyOn(adapter, 'verify').mockImplementation((ctx, bars) => {
    if (designRunStore.phase === 'autoDesign') now++;
    return verify(ctx, bars);
  });
  const partial = await runFamilies(entry, 0);
  expect(partial.ok).toBe(false);
  expect(familyOf(partial, 'column').processed).toBe(1);
  expect(familyOf(partial, 'beam').processed).toBe(0);
  expect(detail).not.toHaveBeenCalled();
});

it.each(['sync', 'worker'] as const)('known wrong result: #1927 — review withholds undetailed %s family results after interruption', async entry => {
  await ready('rc-qa-diagnostic');
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  const adapter = designRunStore.currentAdapter()!;
  const verify = adapter.verify.bind(adapter);
  vi.spyOn(adapter, 'verify').mockImplementation((ctx, bars) => {
    if (designRunStore.phase === 'autoDesign' && ctx.elementType === 'beam') now++;
    return verify(ctx, bars);
  });
  const report = entry === 'sync' ? designRunStore.designFamilies(['column', 'beam'], { maxRunMs: 0 })
    : await designFamiliesWithWorkerYields(['column', 'beam'], { maxRunMs: 0 });
  expect(report.ok).toBe(false);
  expect(familyOf(report, 'column')).toMatchObject({ state: 'failed', designed: 0, errorKey: 'report.qty.noDetailing' });
  const columns = familyOf(report, 'column');
  expect(columns.processed).toBeGreaterThan(0);
  expect(columns.awaitingDetailing).toBeGreaterThan(0);
  expect(columns.notModelled).toBe(columns.processed - columns.refused - columns.awaitingDetailing!);
  expect(familyOf(report, 'beam').errorParams?.notReached).toBe(verificationStore.runSummary!.notReached);
  const beams = [...verificationStore.contexts.values()].filter(ctx => ctx.elementType === 'beam').length;
  const beam = familyOf(report, 'beam');
  expect(beams - beam.processed).toBeGreaterThan(0);
  expect(beam.errorParams?.notReached).toBe(beams - beam.processed);
  for (const f of ['column', 'beam'] as const) {
    const r = familyOf(report, f);
    expect(r.designed + r.refused + r.notModelled + (r.awaitingDetailing ?? 0)).toBe(r.processed);
  }
});

it.each(['autoDesign', 'designAll'] as const)('known wrong result: #1927 — %s returns a translated interruption', async (command) => {
  await ready('rc-qa-diagnostic');
  expect(designRunStore.computeDemands().ok).toBe(true);
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => ++now);
  const result = command === 'designAll' ? designRunStore.designAll({ maxRunMs: 0 })
    : designRunStore.autoDesign(verificationStore.contexts.keys(), { maxRunMs: 0 });
  expect(verificationStore.runSummary?.notReached).toBeGreaterThan(0);
  expect(result).toMatchObject({ ok: false, reasonKey: 'design.cmd.truncated' });
});
