import { describe, expect, it } from 'vitest';
import { stageLabel } from '../stage-names';
import { newStudy, type ExcavationStudy, type FootingStudy } from '../study';

const t = (key: string) => ({ 'ground.stage.rest': 'At rest', 'ground.stage.load': 'Loaded', 'ground.stage.safety-long': 'Long-term safety', 'ground.stage.dig': 'Dig to', 'ground.stage.safety': 'Safety' } as Record<string, string>)[key] ?? key;

describe('the name a stage is shown by', () => {
  it('says the combination of a footing and the depth of a dig', () => {
    const footing = { ...(newStudy('footing', 1, 'F', 'soil') as FootingStudy), loads: [{ name: 'D + L', n: 1, h: 0, m: 0 }, { name: 'W', n: 1, h: 0, m: 0 }] };
    expect(stageLabel(footing, 'rest', t)).toBe('At rest');
    expect(stageLabel(footing, 'load-1', t)).toBe('Loaded · W');
    expect(stageLabel(footing, 'safety-long-0', t)).toBe('Long-term safety · D + L');
    const excavation = { ...(newStudy('excavation', 2, 'E', 'soil') as ExcavationStudy), levels: [2, 4.5] };
    expect(stageLabel(excavation, 'dig-1', t)).toBe('Dig to 4.5 m');
    expect(stageLabel(excavation, 'safety', t)).toBe('Safety');
    expect(stageLabel(excavation, 'unknown', t)).toBe('unknown');
  });
});
