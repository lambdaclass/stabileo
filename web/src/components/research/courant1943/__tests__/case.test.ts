import { describe, expect, it } from 'vitest';
import closed from '../../../../../../research/benchmarks/courant-1943/reference-results/closed-form.json';
import validation from '../../../../../../research/benchmarks/courant-1943/VALIDATION.json';
import { ASPECTS, AUTOMATIC, editorModel, exact, geometry, LEVELS, shaft, twistOf, uniformRows, WIDTH } from '../case';

describe('Courant 1943 case', () => {
  it('evaluates the exact series of the reference script, scaled to the page’s 10 cm bar', () => {
    for (const aspect of ASPECTS) {
      const unit = closed[String(aspect) as keyof typeof closed];
      expect(exact(aspect, 1).j).toBeCloseTo(unit.j, 14);
      expect(exact(aspect, 1).tauMax).toBeCloseTo(unit.tauMax, 14);
      expect(exact(aspect).j / WIDTH ** 4).toBeCloseTo(unit.j, 12);
    }
  });

  it('ships uniform meshes whose J stays below the exact value and closes in on it', () => {
    for (const aspect of ASPECTS) {
      const { rows, exactJ } = uniformRows(aspect);
      rows.forEach((r, i) => {
        expect(r.j).toBeLessThan(exactJ);
        if (i) expect(r.j).toBeGreaterThan(rows[i - 1].j);
      });
    }
    expect(LEVELS[AUTOMATIC]).toBe(0.0005);
    expect(validation.observations.delaunay.map((d) => d.maxArea)).toEqual(LEVELS);
  });

  it('builds a closed rectangle of the right size for the app’s section solver', () => {
    const g = geometry(2);
    expect(g.polygons).toHaveLength(1);
    const xs = g.polygons[0].vertices.map((v) => v[0]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(2 * WIDTH, 15);
  });

  it('opens a fixed shaft under an end torque that uses the computed J', () => {
    const j = exact(1).j;
    const m = editorModel(1, j, 'Shaft', 'Torque');
    expect(m.m).toBe('3d');
    expect(m.sc[0][4]).toMatchObject({ j });
    expect(m.l[0].data.mx).toBe(1);
    const s = shaft(1, j);
    expect(twistOf(s)).toBeCloseTo((s.torque * s.length) / (((s.e * 1000) / (2 * (1 + s.nu))) * j), 15);
  });
});
