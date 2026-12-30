import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import RcMapCard from '../RcMapCard.svelte';
import { readRow } from '../../../../lib/rc-sheets/governing';
import { check } from '../../../../lib/rc-sheets/types';

const card = (...verifications: ReturnType<typeof check>[]) => render(RcMapCard, { props: {
  card: { name: 'V6', status: verifications.every((c) => c.ok) ? 'ok' : 'fail', size: '30×60 cm', bars: '3Ø12', reading: readRow({ verifications }) },
} }).body.replace(/<!--.*?-->/g, '');
const shear = check('rcSheets.v.shear', true, { clause: '§22.5', ratio: 0.58 });

describe('the card of the element pointed at', () => {
  it('never puts another check\'s ratio beside the one that fails without its own', () => {
    const html = card(shear, check('rcSheets.v.hanger', false, { clause: '—' }));
    expect(html).not.toMatch(/\d+ %/);
    expect(html).not.toContain('—');
  });

  it('gives the ratio and the clause of the check that decides', () => {
    expect(card(shear)).toMatch(/58 %.*§22\.5/s);
    expect(card(shear, check('rcSheets.v.punching', false, { clause: '§22.6', ratio: 1.2 }))).toMatch(/120 %.*§22\.6/s);
  });
});
