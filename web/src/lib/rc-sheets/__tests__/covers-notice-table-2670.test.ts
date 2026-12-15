import { describe, it, expect } from 'vitest';
import { defaultDesignData, tableCoverFor, withCirsocCovers, type ProjectDesignData } from '../../model/design-data';
import { coverShortfalls, coversNotice, type CoverWords } from '../covers-notice';
import { mainBarCoverMm } from '../../codes/cirsoc201/cover';
import { SLAB_MESH_DIAMETERS, BEAM_BAR_RANGE, COLUMN_BAR_RANGE } from '../../model/reinforcement-bars';
import es from '../../i18n/locales/es';

const fill = (s: string, p: Record<string, string | number> = {}) => s.replace(/\{(\w+)\}/g, (m, k: string) => (k in p ? String(p[k]) : m));
const ES: CoverWords = {
  t: (k) => (es as Record<string, string>)[k] ?? k,
  tp: (k, p) => fill((es as Record<string, string>)[k] ?? k, p),
  tpn: (k, n, p) => fill((es as Record<string, string>)[`${k}.${n === 1 ? 'one' : 'other'}`] ?? k, { ...p, n }),
  inSentence: (l) => l.toLocaleLowerCase('es'),
  locale: 'es',
};

const withCovers = (c: ProjectDesignData['covers']): ProjectDesignData => ({ ...defaultDesignData(), longDiametersMm: [10, 12, 16, 20, 25, 32], covers: c });
const old = { beam: 0.025, column: 0.025, slab: 0.025, wall: 0.025, footing: 0.025 };

describe('the sheets check covers against CIRSOC 201 Table 20.5.1.3.1 in every build', () => {
  it('states the minimum the table arithmetic in the same line gives, from the bars the rows choose among', () => {
    expect(BEAM_BAR_RANGE.max).toBe(25);
    expect(COLUMN_BAR_RANGE.max).toBe(32);
    const list = coverShortfalls(withCovers(old), { covers: old }, mainBarCoverMm);
    expect(list.map((s) => [s.kind, s.cover, s.minimum, s.target])).toEqual([['beam', 25, 27, 30], ['column', 25, 29, 30], ['footing', 25, 55, 55]]);
    expect(list[0]!.rule).toEqual({ kind: 'main', stirrup: 8, db: 25, base: 35, dbAdd: 5, need: 35 });
    expect(list[1]!.rule).toEqual({ kind: 'main', stirrup: 8, db: 32, base: 35, dbAdd: 5, need: 37 });
    for (const s of list) if (s.rule.kind === 'main') expect(s.minimum).toBe(s.rule.need - s.rule.stirrup);
    expect(coversNotice(list, ES).items[0]).toBe('Vigas: 25 mm (valor por defecto anterior del programa). La tabla pide recubrimiento + estribo ≥ máx(35; db + 5) mm; con estribo Ø8 y barras de hasta Ø25 quedan 25 + 8 = 33 mm, menos que 35 mm. Mínimo: 27 mm.');
    expect(coversNotice(list, ES).button).toBe('Pasar a 30 mm (vigas y columnas), 55 mm (zapatas) y volver a dimensionar');
  });

  it('flags a slab cover under the table\'s 25 mm for its mesh bars, and passes one at it', () => {
    expect(Math.max(...SLAB_MESH_DIAMETERS) + 5).toBeLessThanOrEqual(25);
    const at = { beam: 0.03, column: 0.03, slab: 0.025, wall: 0.025, footing: 0.055 };
    expect(coverShortfalls(withCovers(at), { covers: at }, mainBarCoverMm)).toEqual([]);
    const thin = { ...at, slab: 0.02, wall: 0.02 };
    const list = coverShortfalls(withCovers(thin), { covers: thin }, mainBarCoverMm);
    expect(list.map((s) => [s.kind, s.cover, s.minimum, s.target, s.rule.kind])).toEqual([['slab', 20, 25, 25, 'mesh'], ['wall', 20, 25, 25, 'mesh']]);
  });

  it('sets each cover to the table\'s minimum rounded up to 5 mm', () => {
    expect(tableCoverFor(withCovers(old), 'beam')).toBeCloseTo(0.027, 12);
    expect(tableCoverFor(withCovers(old), 'footing')).toBeCloseTo(0.055, 12);
    expect(withCirsocCovers(withCovers(old), tableCoverFor).covers).toEqual({ beam: 0.03, column: 0.03, slab: 0.025, wall: 0.025, footing: 0.055 });
  });
});
