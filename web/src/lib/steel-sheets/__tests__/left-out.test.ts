/** The steel members the sheet does not check are said, each with why, and kept out of it. */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { modelStore, historyStore, uiStore } from '../../store/index';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { steelLeftOut, steelMemberIds } from '../sheet';
import { num } from '../format';
import { i18n } from '../../i18n';

const sec = (name: string) => { const p = profileByName(name)!; return modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never); };

describe('the steel members a sheet leaves out', () => {
  beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('names an inactive member and one of variable section, and checks the rest', () => {
    const steel = modelStore.addMaterial({ name: 'F-24', e: 200000, nu: 0.3, rho: 78.5, fy: 235, fu: 360 } as never);
    const a = sec('IPE 300'), b = sec('IPE 400');
    const n = [0, 4, 8, 12].map((x) => modelStore.addNode(x, 0, 3));
    const els = [0, 1, 2].map((i) => modelStore.addElement(n[i]!, n[i + 1]!, 'frame'));
    for (const e of els) { modelStore.updateElementMaterial(e, steel); modelStore.updateElementSection(e, a); }
    modelStore.updateElement(els[1]!, { behaviour: 'inactive' } as never);
    modelStore.updateElement(els[2]!, { variableSection: { sectionJ: b } } as never);
    expect(steelMemberIds()).toEqual([els[0]]);
    expect(steelLeftOut()).toEqual([{ elementId: els[1], reason: 'notDesigned' }, { elementId: els[2], reason: 'variable' }]);
  });

  it('writes its numbers with the reader’s decimal separator', () => {
    const before = i18n.locale;
    try {
      i18n.locale = 'es';
      expect(num(0.853, 2)).toBe('0,85');
      i18n.locale = 'en';
      expect(num(0.853, 2)).toBe('0.85');
    } finally { i18n.locale = before; }
  });
});
