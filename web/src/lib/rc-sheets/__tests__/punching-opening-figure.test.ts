import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import RcPunchingSvg from '../../../components/pro/rc-sheets/RcPunchingSvg.svelte';
import { criticalGeometry } from '../../engine/detailing/punching-moment';
import { setLocale } from '../../i18n';
import type { PunchingFigure } from '../punching-row';

const rect = (x0: number, y0: number, x1: number, y1: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const PLAIN: PunchingFigure = { b: 0.4, h: 0.4, d: 0.16, offset: 0.08, rounded: false, bo: 2.24, clause: '22.6.4.1', position: 'interior', openBearingDeg: null };
const withHole = (hole: Array<{ x: number; y: number }>): PunchingFigure => {
  const g = criticalGeometry(0.4, 0.4, 0.16, 'interior', 'x', undefined, undefined, [hole]);
  return { ...PLAIN, opening: { share: g.lost / PLAIN.bo, reach: 0.8, left: g.sides, outlines: [hole] } };
};
const draw = (fig: PunchingFigure) => { setLocale('en'); return render(RcPunchingSvg, { props: { fig, name: 'N1' } }).body; };
const numbers = (s: string) => (s.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

describe('the drawing of a joint with openings near its column', () => {
  it('draws each opening and the perimeter it leaves, to one scale', () => {
    const fig = withHole(rect(0.35, -0.15, 0.65, 0.15)), body = draw(fig);
    const hole = numbers(body.match(/<polygon points="([^"]+)"/)![1]!), xs = hole.filter((_, i) => i % 2 === 0);
    const column = numbers(body.match(/<rect [^>]*class="col[^>]*>/)![0]), k = column[2]! / fig.b;
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(0.3 * k, 6);
    const left = numbers(body.match(/<path d="([^"]+)"[^>]*data-testid="rc-punching-perimeter-left"/)![1]!.replace(/[ML]/g, ' '));
    let length = 0;
    for (let i = 0; i < left.length; i += 4) length += Math.hypot(left[i + 2]! - left[i]!, left[i + 3]! - left[i + 1]!);
    expect(length / k).toBeCloseTo(fig.bo * (1 - fig.opening!.share), 6);
  });

  it('reaches out to an opening farther than the perimeter', () => {
    const body = draw(withHole(rect(0.9, -0.15, 1.2, 0.15)));
    const slab = numbers(body.match(/<svg x="[^"]+" y="[^"]+" width="([^"]+)"/)![1]!)[0]!;
    const xs = numbers(body.match(/<polygon points="([^"]+)"/)![1]!).filter((_, i) => i % 2 === 0);
    expect(Math.min(...xs)).toBeLessThan(slab);
  });

  it('draws neither for a joint without openings', () => {
    const body = draw(PLAIN);
    expect(body).toContain('data-testid="rc-punching-perimeter"');
    expect(body).not.toMatch(/rc-punching-opening|rc-punching-perimeter-left/);
  });
});
