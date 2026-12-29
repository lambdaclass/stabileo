import { describe, it, expect } from 'vitest';
import { checkShear } from '../cirsoc201';

const shallow = { fc: 25, fy: 420, cover: 0.025, b: 0.30, h: 0.25, stirrupDia: 6 };
const sparse = { legs: 2, spacing: 0.30 };
const opts = (edition: '2005' | '2025') => ({ edition, AsTensionCm2: 6 });

describe('CIRSOC 201 Tabla 9.6.3.1: a beam up to 250 mm deep', () => {
  it('needs Av,min under 2025 once Vu exceeds φVc', () => {
    const { phiVc } = checkShear(shallow, 1, 0, opts('2025'), sparse);
    const below = checkShear(shallow, 0.95 * phiVc, 0, opts('2025'), sparse);
    expect(below.steps.some((s) => s.includes('Av < Av,mín'))).toBe(false);
    const above = checkShear(shallow, 1.02 * phiVc, 0, opts('2025'), sparse);
    expect(above.ratio).toBeLessThan(1);
    expect(above.status).toBe('fail');
    expect(above.steps.some((s) => s.includes('Av < Av,mín'))).toBe(true);
  });

  it('stays exempt under 2005 at the same shear', () => {
    const { phiVc } = checkShear(shallow, 1, 0, opts('2005'), sparse);
    const r = checkShear(shallow, 1.02 * phiVc, 0, opts('2005'), sparse);
    expect(r.steps.some((s) => s.includes('Av < Av,mín'))).toBe(false);
  });
});
