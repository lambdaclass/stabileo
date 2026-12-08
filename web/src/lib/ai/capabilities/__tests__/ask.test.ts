import { describe, it, expect } from 'vitest';
import { askAnswerPrompt, parseAsk } from '../ask';
import { outcomeFromToolCall } from '../build-model';
import { toolDefinitions } from '../registry';

const ASK = {
  reading: [{ label: 'Span', value: '24 m', source: 'written' }, { label: 'Height', value: '7 m', source: 'guessed' }, { label: '', value: 'x', source: 'written' }],
  questions: [{ question: 'Columns?', options: ['Latticed', 'Solid web'], recommended: 0 }, { question: 'Only one option', options: ['A'], recommended: 0 }, { question: 'Truss?', options: ['Pratt', 'Warren', 'Howe'], recommended: 7 }],
};

describe('the AI asking before it builds', () => {
  it('keeps each reading with its source and each question with its options, dropping what cannot be shown', () => {
    const a = parseAsk(ASK);
    expect(a.reading).toEqual([{ label: 'Span', value: '24 m', source: 'written' }, { label: 'Height', value: '7 m', source: 'estimated' }]);
    expect(a.questions).toEqual([{ question: 'Columns?', options: ['Latticed', 'Solid web'], recommended: 0 }, { question: 'Truss?', options: ['Pratt', 'Warren', 'Howe'], recommended: 0 }]);
    expect(() => parseAsk({ questions: [{ question: 'x', options: ['only'] }] })).toThrow();
  });

  it('sends the person\'s corrections and answers, and builds without asking again', () => {
    const a = parseAsk(ASK);
    const p = askAnswerPrompt(a, { reading: ['24 m', '8 m'], choices: ['Solid web', 'Warren'], decideForMe: false });
    expect(p).toContain('- Height: 8 m (corrected from 7 m)');
    expect(p).toContain('- Span: 24 m\n');
    expect(p).toContain('- Columns? Solid web');
    expect(p).toContain('do not ask again');
    expect(askAnswerPrompt(a, { reading: ['24 m', '7 m'], choices: ['', ''], decideForMe: true })).toContain('use the options you recommended:\n- Columns? Latticed\n- Truss? Pratt');
  });

  it('is an answer of its own, offered in every mode', () => {
    expect(outcomeFromToolCall('ask_before_building', { ...ASK, interpretation: 'Before I build it:' })).toMatchObject({ kind: 'ask', message: 'Before I build it:' });
    for (const mode of ['2d', '3d']) expect(toolDefinitions(mode, false).map((t) => t.name)).toContain('ask_before_building');
  });
});
