import { describe, expect, it } from 'vitest';
import { codeLore } from '../code-lore';
import { MATERIAL_DESIGN_CODES } from '../structural-grades';

describe('code lore', () => {
  it('is found for the Brazilian steel codes under the name the picker gives them', () => {
    const brazilian = MATERIAL_DESIGN_CODES.filter((c) => c.region === 'BR');
    expect(brazilian.map((c) => c.name)).toContain('NBR 8800:2024');
    for (const c of brazilian) expect(codeLore(c.name), c.name).not.toBeNull();
    expect(codeLore('NBR 8800:2024')!.since).toContain('2024');
  });
});
