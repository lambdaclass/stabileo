import { describe, expect, it } from 'vitest';
import { readRequest } from '../stated';
import { inReferenceTerms, reference, sameReading, verdict, type ReferenceCase } from './measure';

const all = [...reference('reference-v1.json'), ...reference('reference-earlier.json')];
const read = all.filter((c) => c.expect && verdict(c) === 'read');

describe('a request is read from its own words', () => {
  it('each value comes with the words it was read from', () => {
    const r = readRequest('Voladizo de 3 m con 5 kN en la punta y 2 kN/m hacia abajo, sin peso propio')!;
    expect(r.structure).toEqual({ value: 'cantilever', from: 'Voladizo' });
    expect(r.length).toEqual({ value: 3, from: '3 m' });
    expect(r.supports).toBeNull();
    expect(r.selfWeight).toEqual({ value: false, from: 'sin peso propio' });
    expect(r.loads).toEqual([
      { kind: 'point', value: 5, from: '5 kN en la punta', direction: 'down', directionFrom: null, place: 'tip' },
      { kind: 'line', value: 2, from: '2 kN/m', direction: 'down', directionFrom: 'hacia abajo', place: 'span' },
    ]);
  });

  it('a beam whose supports are not written is read without them', () => {
    expect(readRequest('Viga de 6 m con 10 kN/m')!.supports).toBeNull();
    expect(readRequest('Viga biapoyada de 6 m con 10 kN/m')!.supports).toEqual({ value: 'simple', from: 'biapoyada' });
  });

  it.each([
    ['6 m', '600 cm'], ['6 m', '6000 mm'], ['6 m', '6,0 m'], ['6 m', '6.00 metros'],
    ['10 kN/m', '10000 N/m'], ['10 kN/m', '10,0 kN/m'], ['10 kN/m', '10 kN por metro'], ['10 kN/m', '10 kN/ml'],
  ])('%s and %s state the same', (a, b) => {
    const base = 'Viga simplemente apoyada de 6 m con 10 kN/m';
    const one = readRequest(base)!, other = readRequest(base.replace(a, b))!;
    expect(other).not.toBeNull();
    expect(sameReading(inReferenceTerms(one), inReferenceTerms(other))).toBe(true);
  });

  it('kgf is a force and is turned into kN; kg and t are masses and are not read', () => {
    expect(readRequest('Viga de 6 m con 1000 kgf/m')!.loads[0]!.value).toBeCloseTo(9.80665, 9);
    expect(readRequest('Viga de 6 m con 1000 N/m')!.loads[0]!.value).toBeCloseTo(1, 12);
    expect(readRequest('Viga de 6 m con 1000 kg/m')).toBeNull();
    expect(readRequest('Viga de 6 m con 1 t/m')).toBeNull();
  });

  it.each(['6.000 mm', '6,000 mm', '1.234,5 mm', '6 000 mm'])('a length written %s is not read: its separator may group thousands', (length) => {
    expect(readRequest(`Viga simplemente apoyada de ${length} con 10 kN/m`)).toBeNull();
  });

  it.each(['10 kN/m2', '10 kN/m²', '10 kN·m', '10 kNm', '10 kN m', '10 kN/cm', '-10 kN/m', '+10 kN/m', '10 kN', '0 kN/m', '10'])('a load written %s is not read as a line load', (load) => {
    expect(readRequest(`Viga simplemente apoyada de 6 m con ${load}`)).toBeNull();
  });

  it('clauses in another order state the same', () => {
    const a = readRequest('Viga simplemente apoyada de 6 m con 10 kN/m')!;
    for (const text of ['Con 10 kN/m, una viga simplemente apoyada de 6 m', 'Una viga de 6 m de luz, simplemente apoyada, con 10 kN/m', 'With 10 kN/m, a simply supported beam of 6 m', '10 kN/m, viga de 6 m simplemente apoyada']) {
      expect(sameReading(inReferenceTerms(a), inReferenceTerms(readRequest(text)!)), text).toBe(true);
    }
  });

  it('a direction goes with the load of its own clause, and one alone goes with none', () => {
    const r = readRequest('Voladizo de 3 m con 5 kN en la punta hacia arriba y 2 kN/m')!;
    expect(r.loads.map((l) => [l.kind, l.direction, l.directionFrom])).toEqual([['point', 'up', 'hacia arriba'], ['line', 'down', null]]);
    expect(readRequest('Viga de 6 m con 10 kN/m hacia abajo y hacia arriba')).toBeNull();
    expect(readRequest('Viga hacia arriba de 6 m, con 10 kN/m')).toBeNull();
  });

  it.each([
    'Viga simplemente apoyada de 6 m con 10 kN en la punta',
    'Viga simplemente apoyada de 6 m con 10 kN en el extremo',
    'Viga de 6 m con 10 kN/m en el centro',
    'Viga de 6 m con una carga puntual de 10 kN/m',
    'Viga de 6 m con una carga distribuida de 10 kN en el centro',
    'Viga de 6 m con 10 kN/m con 5 kN en el centro',
    'Viga de 6 m con 10 kN/m y 5 kN/m',
    'Voladizo simplemente apoyado de 3 m con 5 kN/m',
    'Viga de 6 m de luz y 8 m',
    'Viga de 6 m solo con su peso propio y 10 kN/m',
    'Viga de 6 m con peso propio y sin peso propio',
    'Viga de 6 m. Con 10 kN/m',
    'luz de 6 m con 10 kN/m',
  ])('%s is not read', (text) => {
    expect(readRequest(text)).toBeNull();
  });

  it('a message longer than a request is not read', () => {
    expect(readRequest(`Viga de 6 m con 10 kN/m${' por favor'.repeat(30)}`)).toBeNull();
  });
});

/** Portuguese puts its article there: the word then makes a phrase the reader knows, which states the same. */
const MAKES_A_KNOWN_PHRASE: Record<string, string[]> = {
  o: ['Viga biapoiada de 6 m com 10 kN/m, sem o peso próprio', 'Viga biapoiada de 6 m com 10 kN/m, com o peso próprio'],
};

const FOREIGN = ['no', 'not', 'nunca', 'otra', 'another', 'izquierda', 'left', 'triangular', 'kip', '?', 'aproximadamente', 'about', 'o', 'or', 'ou', 'cada', 'entre', 'between', 'momento', 'pórtico', '3d', '-', 'x', '7'];

describe('every word has to be known: a word the reader does not know leaves the request unread', () => {
  it('the requests the reader reads are enough to try it on', () => {
    expect(read.length).toBeGreaterThan(100);
  });

  it.each(FOREIGN)('%s, put between any two words of any request that is read', (word) => {
    const stillRead: string[] = [];
    for (const c of read as ReferenceCase[]) {
      const words = c.text.split(' ');
      for (let at = 0; at <= words.length; at++) {
        const text = [...words.slice(0, at), word, ...words.slice(at)].join(' ');
        if (readRequest(text)) stillRead.push(text);
      }
    }
    expect(stillRead).toEqual(MAKES_A_KNOWN_PHRASE[word] ?? []);
  });

  it('a request cut short at any word is unread, or states what its own words state', () => {
    for (const c of read as ReferenceCase[]) {
      const words = c.text.split(' ');
      for (let keep = 1; keep < words.length; keep++) {
        const got = readRequest(words.slice(0, keep).join(' '));
        if (!got) continue;
        const want = inReferenceTerms(readRequest(c.text)!);
        const cut = inReferenceTerms(got);
        expect(cut.s === want.s && cut.L === want.L, `${words.slice(0, keep).join(' ')}`).toBe(true);
        expect(cut.loads.every((l) => want.loads.some((w) => w.k === l.k && w.v === l.v && w.at === l.at)), words.slice(0, keep).join(' ')).toBe(true);
      }
    }
  });
});
