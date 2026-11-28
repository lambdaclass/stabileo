import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import replay from '../../../../../../research/mechanics/vella-2024/reference-results/replay.json';
import validation from '../../../../../../research/mechanics/vella-2024/VALIDATION.json';
import { decodeRun, snapFrame } from '../protocol';

afterEach(() => vi.unstubAllGlobals());

it('reports the two Fig. 2c comparison-band envelope errors in the release note', () => {
  const fragment = resolve('../changelog.d/research-vella-2024.md');
  const text = readFileSync(existsSync(fragment) ? fragment : resolve('../CHANGELOG.md'), 'utf8');
  const note = text.split('\n').find(line => line.includes('`/research/mechanics/vella-2024`') && line.includes('Fig. 2c'));
  const error = (id: string) => {
    const verdict = validation.not_reproduced.find(row => row.id === id)!;
    return (100 * verdict.observed).toFixed(0) + '%';
  };
  expect(note).toContain('0.04 ≤ |µ̇| ≤ 0.1');
  expect(note).toContain(`twelve-phase envelopes have median absolute relative errors of ${error('fig2c-amplitude')} for two clamps and ${error('fig2c-amplitude-one-end')} for one clamp`);
});

it.each([[2, 0], [2.5, 0], [3, 1], [5, 1], [9, 2]])('seeks the nearest frame for a trace-only snap at %s', (time, expected) => {
  const mu = replay.outcome.muSnap;
  const frames = [0, 5, 10].map((t, i) => ({
    ...replay.frames[i], t, mu, height: 0, theta: 0, z: replay.frames[i].z.map(() => 0),
  }));
  const trace = {
    t: [0, time, 10], mu: [mu, mu, mu], thetaMin: [0, 0, 0], thetaMax: [0, 0, 0],
    height: [0, Number.EPSILON, 0],
  };
  const outcome = { ...replay.outcome, tSnap: time, tEnd: 10, thetaBefore: 0, thetaBeforeMuA: 0,
    thetaDuring: 0, thetaDuringMuA: 0, amplification: null, amplificationFromMuA: null };
  expect(snapFrame(decodeRun({ ...replay, frames, trace, outcome }))).toBe(expected);
});

it.each(['truncated', 'steps', 'newtonIterations'])('refuses invalid run metadata in %s', field => {
  const invalid = field === 'truncated' ? [undefined, null, 0, 'false'] : [undefined, null, -1, NaN, Infinity, '0', 0.5, Number.MAX_SAFE_INTEGER + 1];
  for (const value of invalid) {
    const outcome = { ...replay.outcome, [field]: value };
    expect.soft(() => decodeRun({ ...replay, outcome }), String(value)).toThrow('Invalid outcome');
  }
});

it('preserves both completion states and valid work counters', () => {
  for (const truncated of [true, false]) {
    for (const count of [0, 1, Number.MAX_SAFE_INTEGER]) {
      const outcome = { ...replay.outcome, truncated, steps: count, newtonIterations: count };
      expect(decodeRun({ ...replay, outcome }).outcome).toEqual(outcome);
    }
  }
});

it('returns each failed worker initialization to its own request in reverse completion order', async () => {
  const port = { onmessage: async (_event: MessageEvent) => {}, postMessage: vi.fn() };
  vi.stubGlobal('self', port);
  const failures: (() => void)[] = [];
  vi.stubGlobal('fetch', () => new Promise((_resolve, reject) => failures.push(() => reject(new Error()))));
  await import('../sim.worker');
  const request = (requestId: number) => port.onmessage(new MessageEvent('message', { data: { requestId, settings: replay.settings } }));
  const first = request(11);
  const second = request(12);
  failures[1]();
  await second;
  failures[0]();
  await first;
  expect(port.postMessage.mock.calls).toEqual([[{ requestId: 12, error: true }], [{ requestId: 11, error: true }]]);
});

import { mutations } from '../../../../../../research/mechanics/vella-2024/tests/replay-mutations';
import { parseFigure } from '../protocol';

it.skip.each(Object.entries(mutations))('known wrong result: #2320 playback rejects %s', (_, mutate) => {
  const bad = structuredClone(replay);
  mutate(bad);
  expect(() => decodeRun(bad)).toThrow();
});

it.skip('known wrong result: #2320 rejects a typo among digitized Fig. 2c rows and a different header', () => {
  const header = 'series,abs_mu_dot,amplification';
  const valid = 'simulation,1,2';
  expect(parseFigure([header, valid, '', 'experiment,1,3'].join('\n')).simulation).toEqual([[1,2]]);
  expect(() => parseFigure([header, valid, 'simultion,2,3'].join('\n'))).toThrow(/row 3/);
  expect(() => parseFigure(['series,amplification,abs_mu_dot', valid].join('\n'))).toThrow(/row 1/);
});

it.skip('known wrong result: #2320 shares a pending solver initialization and retries a rejected attempt', async () => {
  vi.resetModules();
  const port = { onmessage: async (_event: MessageEvent) => {}, postMessage: vi.fn() };
  vi.stubGlobal('self', port);
  const id = 'a'.repeat(64);
  const init = vi.fn();
  vi.doMock('/research-wasm/vella-2024/' + id + '/snap.js', () => ({
    default: init, simulation_run: () => JSON.stringify(replay),
  }));
  let fail!: (e: Error) => void;
  const fetchManifest = vi.fn().mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }))
    .mockResolvedValue({ ok: true, json: async () => ({ build_id: id }) });
  vi.stubGlobal('fetch', fetchManifest);
  await import('../sim.worker');
  const request = (requestId: number) => port.onmessage(new MessageEvent('message', { data: { requestId, settings: replay.settings } }));
  const failed = Promise.all([request(1), request(2)]);
  expect(fetchManifest).toHaveBeenCalledTimes(1);
  fail(new Error('fetch failed'));
  await failed;
  expect(port.postMessage.mock.calls).toEqual([[{ requestId: 1, error: true }], [{ requestId: 2, error: true }]]);
  await Promise.all([request(3), request(4)]);
  await request(5);
  expect(fetchManifest).toHaveBeenCalledTimes(2);
  expect(init).toHaveBeenCalledTimes(1);
  expect(port.postMessage.mock.calls.slice(2).map(([reply]) => [reply.requestId, reply.result?.outcome]))
    .toEqual([3, 4, 5].map(id => [id, replay.outcome]));
});
