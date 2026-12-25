import { describe, expect, it } from 'vitest';
import { APP_TOOL, appToolDefinition, appToolPrompt, type AppCommandDoc, MAX_APP_STEPS, parseAppCall } from '../app-tool';
import { buildSystemPrompt, outcomeFromToolCall, buildPromptParts } from '../build-model';
import { int, oneOf } from '../changes/kinds';
import { toolDefinitions } from '../registry';

const COMMANDS: AppCommandDoc[] = [
  { id: 'solve', says: 'calculate the model' },
  { id: 'modal', says: 'natural periods', takes: { modes: int('how many', 1) } },
  { id: 'open', says: 'open a panel', takes: { panel: oneOf('nodes', 'loads') }, needs: ['panel'] },
];

describe('use_app, as the assistant is told of it', () => {
  it('is there with the commands of the place the person is in, and not without them', () => {
    expect(toolDefinitions('3d', true, true, undefined, COMMANDS).find((t) => t.name === APP_TOOL)).toEqual(appToolDefinition(COMMANDS, expect.anything() as never));
    expect(toolDefinitions('3d', true, true).some((t) => t.name === APP_TOOL)).toBe(false);
    expect(buildPromptParts('es', '3d', undefined, undefined, undefined, true, undefined, COMMANDS).system).toContain(appToolPrompt(COMMANDS));
    expect(buildSystemPrompt('es', '3d')).not.toContain(APP_TOOL + ')');
  });
  it('says each command with what it takes', () => {
    expect(appToolPrompt(COMMANDS)).toContain('- modal: natural periods {modes?: how many}');
    expect(appToolPrompt(COMMANDS)).toContain('- open: open a panel {panel: nodes|loads}');
  });
});

describe('a call to use_app', () => {
  it('is its steps, with their settings read, and what to do with what comes out', () => {
    expect(parseAppCall({ steps: [{ command: 'solve' }, { command: 'modal', settings: { modes: 6 } }], then: ' say the first period ' }, COMMANDS))
      .toEqual({ steps: [{ command: 'solve', settings: {} }, { command: 'modal', settings: { modes: 6 } }], then: 'say the first period' });
  });
  it('is read as some models write it: steps by name alone, or as text', () => {
    expect(parseAppCall({ steps: ['solve'] }, COMMANDS).steps).toEqual([{ command: 'solve', settings: {} }]);
    expect(parseAppCall({ steps: '[{"command":"modal","settings":"{\\"modes\\":3}"}]' }, COMMANDS)).toEqual({ steps: [{ command: 'modal', settings: { modes: 3 } }], then: null });
  });
  it.each([
    [{}, /steps must be a list/], [{ steps: [] }, /1 to 12/], [{ steps: Array(MAX_APP_STEPS + 1).fill('solve') }, /1 to 12/],
    [{ steps: ['fly'] }, /must be one of solve, modal, open/], [{ steps: [{ command: 'solve', settings: { hard: true } }] }, /takes no settings/],
    [{ steps: [{ command: 'modal', settings: { modes: 0 } }] }, /whole number from 1/], [{ steps: ['open'] }, /panel/],
  ])('%j is refused with what is wrong', (input, says) => { expect(() => parseAppCall(input, COMMANDS)).toThrow(says as RegExp); });
  it('comes out of the tool call as steps to run, not as a model', () => {
    expect(outcomeFromToolCall(APP_TOOL, { interpretation: 'Calculo.', steps: ['solve'] }, undefined, true, undefined, COMMANDS)).toEqual({ kind: 'app', call: { steps: [{ command: 'solve', settings: {} }], then: null }, message: 'Calculo.' });
  });
});
