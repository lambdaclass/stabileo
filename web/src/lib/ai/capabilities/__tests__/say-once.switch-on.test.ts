import { afterEach, expect, it, vi } from 'vitest';
import { called } from '../../__tests__/provider-replay';
import { buildPromptParts, toolDefinitions } from '..';
import { COMPARE_TOOL } from '../compare';
import { systemWithoutRepeats, toolsWithoutRepeats } from '../say-once';
import { baseIn, COMPARISON, sentFor } from './say-once-fixture';

afterEach(() => vi.unstubAllGlobals());

it('with the switch on, a request says each thing once, the call that corrects it says the same, and the comparison it brings is built', async () => {
  const { system } = buildPromptParts('en', '3d', undefined, undefined, undefined, true), tools = toolDefinitions('3d', false, true);
  const sent = await sentFor([[called(COMPARE_TOOL, { ...COMPARISON, options: [] })], [called(COMPARE_TOOL, COMPARISON)]]);
  expect(sent.outcome.compare?.options.map((o) => o.label)).toEqual(['Pratt', 'Warren']);
  expect(sent).toHaveLength(2);
  expect(sent[0]!.system).toContain(systemWithoutRepeats(system, '3d', tools));
  expect(sent[0]!.system).not.toContain('Available generators');
  expect(sent[0]!.base).toEqual(baseIn(toolsWithoutRepeats(tools)));
  expect(sent[0]!.tools.map((x) => x.name)).toEqual(tools.map((x) => x.name));
  expect([sent[1]!.system, sent[1]!.tools]).toEqual([sent[0]!.system, sent[0]!.tools]);
});
