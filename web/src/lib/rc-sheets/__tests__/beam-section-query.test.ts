import { expect, it } from 'vitest';
import { sectionQueries, sectionQuery } from '../beam-section-query';

const c = { mat: { fc: 30, fy: 420 }, cover: 0.03 };
const d = { b: 0.25, h: 0.6, flange: { bf: 1.2, hf: 0.12 } };
const st = { dia: 8, legs: 2, spacing: 0.15 };

it('uses the current axial force, moment sign and active bars when station faces repeat', () => {
  const bottom = [{ count: 6, dia: 20 }], top = [{ count: 2, dia: 12 }];
  const cut = [{ count: 2, dia: 20 }];
  const query = sectionQueries(c, d);
  for (const [t, k, n, sag] of [
    [bottom, top, 120, true], [top, bottom, -150, false], [cut, top, 0, true],
    [bottom, top, -0, true], [top, cut, 50, false], [bottom, top, -900, true],
  ] as const) {
    expect(query(t, k, st.dia, n, st, sag)).toStrictEqual(sectionQuery(c, d, t, k, st.dia, n, st, sag));
  }
});

it('refreshes both faces after edits within one batch of queries', () => {
  const bottom = [{ count: 3, dia: 16 }], top = [{ count: 2, dia: 12 }];
  const context = { ...c }, section = { ...d }, ties = { ...st };
  const query = sectionQueries(context, section);
  const compare = () => expect(query(bottom, top, ties.dia, 0, ties)).toStrictEqual(
    sectionQuery(context, section, bottom, top, ties.dia, 0, ties),
  );
  compare();
  bottom[0]!.count = 7;
  compare();
  top[0]!.dia = 20;
  compare();
  bottom.push({ count: 2, dia: 12 });
  compare();
  bottom.reverse();
  compare();
  ties.dia = 12;
  compare();
  section.b = 0.55;
  compare();
  context.cover = 0.05;
  compare();
});
