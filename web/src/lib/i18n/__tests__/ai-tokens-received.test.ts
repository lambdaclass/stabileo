import { describe, expect, it } from 'vitest';

const dictionaries = import.meta.glob<{ default: Record<string, string> }>(['../locales/*.ts', '!../locales/index.ts'], { eager: true });
const offered = Object.entries(dictionaries).filter(([, m]) => m.default?.['ai.received.title']);

/** GitHub does not allow stars given in exchange for credits: the tokens are a gift and the star is a separate, free request. */
describe('the notice of tokens received', () => {
  it('is written in the sixteen languages', () => expect(offered).toHaveLength(16));

  it.each(offered)('%s: the star is not tied to the tokens or to the AI', (_, { default: d }) => {
    expect(d['ai.received.title']).toContain('{amount}');
    const token = d['ai.tokens.other'].replace('{n}', '').replace(/^\s*个/, '').trim().toLowerCase();
    for (const key of ['ai.received.star', 'ai.received.starLink']) {
      expect(d[key]).toContain('GitHub');
      expect(d[key]).not.toMatch(/\{|token|\bAI\b/i);
      expect(d[key].toLowerCase()).not.toContain(token);
    }
    for (const key of ['ai.received.title', 'ai.received.body', 'ai.received.try', 'ai.received.comment']) expect(d[key]).not.toContain('GitHub');
  });
});
