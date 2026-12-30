import { describe, expect, it } from 'vitest';

const sheets = import.meta.glob<string>('../*-sheets/*.svelte', { query: '?raw', import: 'default', eager: true });
const BARE = [/rcSheets\.status\.\$\{(?!heldStatus\()[^}]*(status|st)\}/g, /\bst-\{(?!heldStatus\()[\w.$]*\.status\}/g];

describe('no sheet says a row verifies while the project combinations are not confirmed', () => {
  it('reads every sheet', () => expect(Object.keys(sheets).length).toBeGreaterThan(40));

  it.each(Object.keys(sheets))('%s shows a status only as it is held', (file) => {
    expect(BARE.flatMap((r) => sheets[file]!.match(r) ?? [])).toEqual([]);
  });
});
