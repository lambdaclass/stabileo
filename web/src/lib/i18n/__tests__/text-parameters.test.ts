import { describe, expect, it } from 'vitest';

const SOURCES = import.meta.glob('../../../**/*.svelte', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const DROPPED = /(?<![\w.$])t\(\s*(?:'[^']*'|"[^"]*"|`[^`]*`)\s*,/g;

describe('a text with values in it', () => {
  it('is caught by the pattern when it goes through t(), which takes none', () => {
    expect("{t('a.b', { n: 1 })}".match(DROPPED)).toHaveLength(1);
    expect("{tp('a.b', { n: 1 })} {t('a.b')} {x.t('a', 1)}".match(DROPPED)).toBeNull();
  });

  it('goes through tp() in every component', () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(100);
    const lost = Object.entries(SOURCES).flatMap(([file, text]) => (text.match(DROPPED) ?? []).map((hit) => `${file}: ${hit}`));
    expect(lost).toEqual([]);
  });
});
