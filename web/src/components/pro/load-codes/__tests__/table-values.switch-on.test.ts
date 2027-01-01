/** A value a code prints is read as the code prints it: 50 m/s and 10 m, not 50.0 and 10.00. */
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { setLocale } from '../../../../lib/i18n';
import { projectSetup } from '../../../../lib/store/project-setup.svelte';
import IsWindInput from '../india/IsWindInput.svelte';
import NsrWindInput from '../colombia/NsrWindInput.svelte';
import NbrWindInput from '../brazil/NbrWindInput.svelte';
import PeWindInput from '../peru/PeWindInput.svelte';
import VnWindInput from '../vietnam/VnWindInput.svelte';

const PANELS = [[IsWindInput, { city: 'Chennai' }], [NsrWindInput, { region: 4, exposure: 'B' }], [NbrWindInput, {}], [PeWindInput, {}], [VnWindInput, { w0: 0.95 }]] as const;
const body = (c: unknown, value: object) => render(c as never, { props: { value, onchange: () => {} } } as never).body.replace(/<!--.*?-->/gs, '');
const firstColumn = (html: string) => [...html.matchAll(/<tr[^>]*>\s*<td[^>]*>([^<]*)<\/td>/g)].map((m) => m[1]!);

afterEach(() => projectSetup.setUnits({ system: 'SI' }));

describe('the values a code prints', () => {
  it('carry no zeros of their own in SI', () => {
    setLocale('en');
    for (const [c, v] of PANELS) {
      const html = body(c, v);
      const heights = firstColumn(html);
      expect(heights.filter((h) => /\.\d*0$/.test(h))).toEqual([]);
      expect([...html.matchAll(/placeholder="([\d.]+)"/g)].map((m) => m[1]!).filter((p) => /\.\d*0$/.test(p))).toEqual([]);
    }
    expect(body(IsWindInput, { city: 'Chennai' })).toContain('Chennai · 50 m/s');
    expect(body(NsrWindInput, { region: 4, exposure: 'B' })).toContain('placeholder="33"');
  });

  it('are the same heights in feet', () => {
    const metres = firstColumn(body(IsWindInput, { city: 'Chennai' })).map(Number);
    projectSetup.setUnits({ system: 'Imperial' });
    const feet = firstColumn(body(IsWindInput, { city: 'Chennai' })).map(Number);
    expect(metres.length).toBeGreaterThan(3);
    feet.forEach((f, i) => expect(Math.abs(f * 0.3048 - metres[i]!)).toBeLessThan(0.01));
    const said = body(VnWindInput, { w0: 0.95 }).replace(/<[^>]+>/g, ' ');
    expect(said).not.toMatch(/m\/s|kN/);
  });
});
