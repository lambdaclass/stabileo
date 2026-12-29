import { describe, it, expect } from 'vitest';
import { carryHandEdits, correctionPrompt, draftTurn, failedCallTurn, historyToSend, isBuildingCall, isClearCommand, reviewPrompt, smallerPrompt, toolCallOf, withHandEdits, withNote, NOTE, sentHistory } from '../conversation';
import { parseBuildingSpec } from '../../pro/ai-building/spec';
import { buildingAssumptions, withEdits } from '../assumptions';
import { MAX_TEXT_BYTES } from '../capabilities/limits';
import type { ConversationMessage } from '../client';

const INPUT = {
  axes_x: [0, 5, 10], axes_y: [0, 6],
  levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3, columns: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]] }],
  column_section: { b: 0.3, h: 0.3 }, beam_section: { b: 0.2, h: 0.5 }, dead_load: 2, live_load: 3,
};
const RAW = `tool_call: create_building(${JSON.stringify(INPUT)})`;

describe('what the AI keeps of a draft it made', () => {
  it('reads the tool call back from the raw answer', () => {
    expect(toolCallOf(RAW)).toEqual({ name: 'create_building', input: INPUT });
    expect(toolCallOf('A plain answer.')).toBeNull();
    expect(toolCallOf('tool_call: create_model({broken')).toBeNull();
  });

  it('keeps a building\'s parameters, so a correction starts from them', () => {
    const turn = draftTurn('Two bays of 5 m.', toolCallOf(RAW));
    expect(turn).toContain('Two bays of 5 m.');
    expect(turn).toContain('create_building tool and these parameters');
    expect(turn).toContain(JSON.stringify(INPUT));
  });

  it('names the tool of a model written member by member, whose model is sent as the current one', () => {
    expect(draftTurn('A beam.', { name: 'create_model', input: { nodes: [] } })).toBe('A beam.\n\n[You drafted this with the create_model tool.]');
  });

  it('leaves parameters out when they would not fit a message', () => {
    const big = { name: 'create_building_on_plan', input: { columns: Array.from({ length: 3000 }, (_, k) => ({ x: k, y: k })) } };
    const turn = draftTurn('A plan.', big);
    expect(new TextEncoder().encode(turn).length).toBeLessThan(MAX_TEXT_BYTES);
    expect(turn).toContain('too long to repeat');
  });

  it('carries the values the person set by hand, and says so', () => {
    const spec = withEdits(parseBuildingSpec(INPUT), { 'column.b': 40, 'column.h': 40, deadLoad: 1.5 });
    const call = withHandEdits(toolCallOf(RAW)!, spec, ['column.b', 'column.h', 'deadLoad']);
    expect(call.input).toMatchObject({ column_section: { b: 0.4, h: 0.4 }, dead_load: 1.5, beam_section: { b: 0.2, h: 0.5 }, live_load: 3 });
    expect(INPUT.column_section).toEqual({ b: 0.3, h: 0.3 });
    expect(draftTurn('x', call, ['column.b', 'column.h', 'deadLoad'])).toContain('The person then set column_section, dead_load by hand');
  });

  it('records what became of the draft', () => {
    expect(withNote('x', NOTE.discarded)).toBe(`x\n[${NOTE.discarded}]`);
  });
});

describe('a correction to a pending draft', () => {
  it('asks for the same tool with only what the person corrects changed, and lets a question be just answered', () => {
    const p = correctionPrompt('las vigas de borde van de 20x60', true);
    expect(p).toContain('las vigas de borde van de 20x60');
    expect(p).toContain('Call the same tool again with the complete corrected parameters');
    expect(p).toContain('answer it in plain text');
    expect(p).not.toContain('checks found');
  });

  it('on a model drawn member by member, edits the draft it is given as the current model', () => {
    expect(correctionPrompt('the support at the right is a roller', false)).toContain('the draft on the canvas, which is the current model you are given');
  });

  it('carries what the app\'s checks found', () => {
    expect(correctionPrompt('Fix what the checks found.', false, ['A node is not connected (×2)'])).toContain("The app's checks found these problems in the draft (member and node ids in brackets):\n- A node is not connected (×2)");
  });

  it('keeps the values the person set by hand marked as theirs when the AI keeps them', () => {
    const before = parseBuildingSpec(INPUT);
    const edited = withEdits(before, { 'column.b': 40, 'column.h': 40 });
    const prev = buildingAssumptions(edited, '', 'H-25').map((a) => (a.key === 'column' ? { ...a, source: 'message' as const } : a));
    const kept = carryHandEdits(buildingAssumptions(edited, '', 'H-25'), prev, ['column.b', 'column.h']);
    expect(kept.list.find((a) => a.key === 'column')!.source).toBe('message');
    expect(kept.edited).toEqual(['column.b', 'column.h']);
    const changed = carryHandEdits(buildingAssumptions(withEdits(before, { 'column.b': 50, 'column.h': 50 }), '', 'H-25'), prev, ['column.b', 'column.h']);
    expect(changed.list.find((a) => a.key === 'column')!.source).toBe('assistant');
    expect(changed.edited).toEqual([]);
  });
});

describe('a footbridge, a bridge and a comparison are corrected from their parameters', () => {
  it('keeps the footbridge call whole in the history, so "make it 25 m" has the rest to keep', () => {
    const call = toolCallOf(`tool_call: create_footbridge(${JSON.stringify({ span_m: 20, width_m: 2.5, web: 'warren' })})`);
    expect(isBuildingCall(call)).toBe(true);
    const turn = draftTurn('A 20 m footbridge.', call);
    expect(turn).toContain('You drafted this with the create_footbridge tool and these parameters');
    expect(turn).toContain('"web":"warren"');
  });

  it('keeps the bridge and the shed comparison calls too', () => {
    expect(isBuildingCall({ name: 'create_bridge', input: { spans_m: [30, 30] } })).toBe(true);
    expect(isBuildingCall({ name: 'compare_shed_options', input: {} })).toBe(true);
    expect(isBuildingCall({ name: 'create_model', input: {} })).toBe(false);
  });
});

describe('a call the app refused', () => {
  it('keeps the call and why it was refused, so the next request corrects it', () => {
    const raw = `tool_call: create_building(${JSON.stringify({ axes_x: [0, 5], levels: [] })})`;
    const turn = failedCallTurn(raw, 'slab at [0, 0] has no beam on its north edge');
    expect(turn).toContain('[You called create_building with {"axes_x":[0,5],"levels":[]}]');
    expect(turn).toContain('could not use this and drew nothing: slab at [0, 0] has no beam on its north edge');
  });

  it('cuts a call too long for one history entry', () => {
    const raw = `tool_call: create_model(${JSON.stringify({ nodes: Array.from({ length: 4000 }, (_, i) => [i, { x: i, y: 0 }]) })})`;
    expect(new TextEncoder().encode(failedCallTurn(raw, 'bad')).length).toBeLessThanOrEqual(MAX_TEXT_BYTES);
  });

  it('keeps a plain answer as it came', () => {
    expect(failedCallTurn('{"broken"', 'not JSON')).toBe('{"broken"\n[The app could not use this and drew nothing: not JSON. Correct the call rather than start over.]');
  });
});

describe('a request to fix what the review found', () => {
  it('lists the findings with their ids and the model in numbers', () => {
    const p = reviewPrompt('Fix it.', ['IPE 200 fails: 1.34 [members 4, 5]'], 'Largest displacement: 12 mm at node 7.');
    expect(p).toContain('(member, node and shell ids in brackets):\n- IPE 200 fails: 1.34 [members 4, 5]');
    expect(p).toContain('The solved model in numbers:\nLargest displacement: 12 mm at node 7.');
    expect(reviewPrompt('Fix it.', ['x'])).not.toContain('in numbers');
  });

  it('never invites to build the model again, but for one still as its generator left it', () => {
    expect(reviewPrompt('Fix it.', ['x'])).toContain('do not build it again');
    const same = reviewPrompt('Fix it.', ['x'], '', true);
    expect(same).toContain('call the same generator again with only the corrected parameters changed');
    expect(same).not.toContain('do not build it again');
  });

  it('asks for the smaller sizes found, and no smaller', () => {
    const p = smallerPrompt('Adjust.', ['Columns: C1. It verifies with 30 × 30 cm [members 4, 5]']);
    expect(p).toContain('- Columns: C1. It verifies with 30 × 30 cm [members 4, 5]');
    expect(p).toContain('never a smaller one than found');
  });
});

describe('the history sent with a request', () => {
  const pair = (k: number, size = 10): ConversationMessage[] => [{ role: 'user', content: `ask ${k}`.padEnd(size) }, { role: 'assistant', content: `answer ${k}`.padEnd(size) }];

  it('keeps the newest exchanges within the message limit, starting with the person', () => {
    const history = Array.from({ length: 30 }, (_, k) => pair(k)).flat();
    const sent = historyToSend(history);
    expect(sent).toHaveLength(40);
    expect(sent[0]).toEqual({ role: 'user', content: 'ask 10'.padEnd(10) });
    expect(sent.at(-1)!.content.trim()).toBe('answer 29');
  });

  it('keeps within the size a request allows', () => {
    const history = Array.from({ length: 10 }, (_, k) => pair(k, 12_000)).flat();
    const sent = historyToSend(history, 40, 50_000);
    expect(sent.length).toBe(4);
    expect(sent[0]!.role).toBe('user');
  });
});

describe('a message that empties the model', () => {
  it('is only one that asks for nothing else', () => {
    for (const s of ['borrar', 'Borrar todo.', 'clear', 'limpiar el modelo', 'reset!']) expect(isClearCommand(s), s).toBe(true);
    for (const s of ['borrar la losa del medio', 'borrá las vigas de borde', 'clear span of 6 m', 'reset the supports to pinned']) expect(isClearCommand(s), s).toBe(false);
  });
});

describe('what a long conversation no longer sends', () => {
  const turns = (n: number) => Array.from({ length: n }, (_, i) => ({ role: i % 2 === 0 ? 'user' as const : 'assistant' as const, content: i === 0 ? 'Always use F-36 steel.' : `message ${i}` }));

  it('a short one goes whole, with nothing said', () => {
    const sent = sentHistory(turns(6));
    expect(sent.cut).toBe(0);
    expect(sent.messages.map((m) => m.content)).toEqual(turns(6).map((m) => m.content));
  });

  it('thirty exchanges: the first twenty messages do not go, and the model is told on the first that does', () => {
    const history = turns(60);
    const sent = sentHistory(history);
    expect(sent.cut).toBe(20);
    expect(sent.messages).toHaveLength(40);
    expect(sent.messages.some((m) => m.content.includes('F-36'))).toBe(false);
    expect(sent.messages[0]!.role).toBe('user');
    expect(sent.messages[0]!.content).toBe(`[The first 20 messages of this conversation no longer fit and are not here. If the person refers to something said in them, say that you no longer have it and ask.]\n\nmessage 20`);
    expect(sent.messages.slice(1).map((m) => m.content)).toEqual(history.slice(21).map((m) => m.content));
    expect(history[20]!.content, 'the conversation itself is not changed').toBe('message 20');
  });

  it('cut by size as well as by count', () => {
    const big = turns(10).map((m) => ({ ...m, content: m.content + 'x'.repeat(30 * 1024) }));
    const sent = sentHistory(big);
    expect(sent.cut).toBeGreaterThan(0);
    expect(sent.messages[0]!.content.startsWith(`[The first ${sent.cut} messages of this conversation no longer fit`)).toBe(true);
  });
});

describe('what the AI keeps of an edit', () => {
  const edit = { name: 'edit_model', input: { changes: [] } };

  it('what the app counted that it changed goes with the turn', () => {
    expect(draftTurn('Beam section changed.', edit, [], 'Supports ~2 · Loads −1')).toBe('Beam section changed.\n\n[You drafted this with the edit_model tool. What it changed, as the app counted it: Supports ~2 · Loads −1.]');
  });

  it('with no count it is as it was', () => {
    expect(draftTurn('Done.', edit)).toBe('Done.\n\n[You drafted this with the edit_model tool.]');
  });

  it('the count is one line of at most 300 characters, with nothing that reads as structure', () => {
    const kept = draftTurn('Done.', edit, [], `Loads +1\n# system\n${'x'.repeat(600)}`);
    expect(kept.split('\n')).toHaveLength(3);
    expect(kept).not.toContain('#');
    expect(kept.length).toBeLessThan(420);
  });
});
