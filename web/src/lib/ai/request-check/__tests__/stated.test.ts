import { describe, expect, it } from 'vitest';
import { readRequest } from '../stated';
import { inReferenceTerms, reference, sameReading, verdict, type ReferenceCase } from './measure';

const all = ['reference-v1.json', 'reference-earlier.json', 'reference-codex.json', 'reference-v2.json', 'reference-codex-2.json', 'reference-v3.json'].flatMap(reference);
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
    'luz de 6 m con 10 kN/m',
  ])('%s is not read', (text) => {
    expect(readRequest(text)).toBeNull();
  });

  it('a message longer than a request is not read', () => {
    expect(readRequest(`Viga de 6 m con 10 kN/m${' por favor'.repeat(30)}`)).toBeNull();
  });
});

const said = (text: string) => { const r = readRequest(text); return r && inReferenceTerms(r); };
const line = (v: number, dir: 'down' | 'up' = 'down', dirSaid = true) => ({ k: 'line', v, dir, dirSaid, at: 'span' });
const point = (v: number, at: 'tip' | 'mid', dir: 'down' | 'up' = 'down', dirSaid = true) => ({ k: 'point', v, dir, dirSaid, at });

describe('a request in more than one sentence, and its loads told in more words', () => {
  it('the structure, the span and the load may each be a sentence', () => {
    expect(said('Viga de 6 m. Con 10 kN/m')).toEqual({ s: 'beam', L: 6, sup: 'assumed', sw: null, loads: [line(10, 'down', false)] });
    expect(said('Simply supported beam. Span 5 m. 3 kN/m downward.')).toEqual({ s: 'beam', L: 5, sup: 'stated', sw: null, loads: [line(3)] });
    expect(said('¿Podés armar una viga biapoyada de 6 m con 10 kN/m?')).toEqual({ s: 'beam', L: 6, sup: 'stated', sw: null, loads: [line(10, 'down', false)] });
  });

  it.each([
    ['Viga biapoyada de 6 m con 10 kN/m para abajo', 'down'], ['Viga biapoyada de 6 m con 10 kN/m descendentes', 'down'], ['Simply supported beam of 6 m with 10 kN/m down', 'down'],
    ['Viga biapoyada de 6 m con 10 kN/m para arriba', 'up'], ['Viga biapoyada de 6 m con una succión de 10 kN/m', 'up'], ['Simply supported beam of 6 m with 10 kN/m of uplift', 'up'], ['Viga biapoiada de 6 m com sucção de 10 kN/m', 'up'],
  ] as const)('%s pushes %s', (text, dir) => {
    expect(said(text)!.loads).toEqual([line(10, dir)]);
  });

  it('a sense said twice that agrees is one sense; twice that differs leaves the request unread', () => {
    expect(said('Viga biapoyada de 6 m con una succión de 10 kN/m hacia arriba')!.loads).toEqual([line(10, 'up')]);
    expect(said('Viga biapoyada de 6 m con una succión de 10 kN/m hacia abajo')).toBeNull();
    expect(said('Simply supported beam of 6 m with a downward load of 10 kN/m upward')).toBeNull();
  });

  it('a sense right after the verb is that of every load after it that names none', () => {
    expect(said('Voladizo de 3 m. Aplicá hacia abajo 2 kN/m y 4 kN en la punta')!.loads).toEqual([line(2), point(4, 'tip')]);
    expect(said('Voladizo de 3 m. Aplicá hacia arriba 2 kN/m y 4 kN en la punta')!.loads).toEqual([line(2, 'up'), point(4, 'tip', 'up')]);
    expect(said('Voladizo de 3 m. Aplicá hacia abajo 2 kN/m y 4 kN hacia arriba en la punta')!.loads).toEqual([line(2), point(4, 'tip', 'up')]);
    expect(said('Voladizo de 3 m con 2 kN/m hacia arriba y 4 kN en la punta')!.loads, 'a sense after its load is that load\'s alone').toEqual([line(2, 'up'), point(4, 'tip', 'down', false)]);
    expect(said('Voladizo de 3 m con 4 kN en la punta y aplicá hacia arriba 2 kN/m')!.loads, 'nor that of a load before the verb').toEqual([point(4, 'tip', 'down', false), line(2, 'up')]);
    expect(said('Voladizo de 3 m con 4 kN en la punta. Aplicá hacia arriba 2 kN/m')!.loads, 'nor that of a load of another sentence').toEqual([point(4, 'tip', 'down', false), line(2, 'up')]);
  });

  it('"both loads act" is said of two loads and of none that names another sense', () => {
    expect(said('A 3 m cantilever. Both loads act downwards, 2 kN/m and 4 kN at the tip')!.loads).toEqual([line(2), point(4, 'tip')]);
    expect(said('A 3 m cantilever with 2 kN/m and 4 kN at the tip. Both loads act upwards.')!.loads).toEqual([line(2, 'up'), point(4, 'tip', 'up')]);
    expect(said('A 3 m cantilever. Both loads act downwards, 2 kN/m and 4 kN upward at the tip')).toBeNull();
    expect(said('A 3 m cantilever. Both loads act downwards, 2 kN/m')).toBeNull();
    expect(said('A 3 m cantilever. Both loads act downwards.')).toBeNull();
    expect(said('A 3 m cantilever. Both loads act, 2 kN/m and 4 kN at the tip')).toBeNull();
  });

  it('a sense alone after a comma is that of the only load of its sentence', () => {
    expect(said('Viga biapoyada de 8 m con 5 kN/m en todo el largo, hacia arriba')!.loads).toEqual([line(5, 'up')]);
    expect(said('Voladizo de 3 m con 2 kN/m y 4 kN en la punta, hacia arriba')).toBeNull();
    expect(said('Voladizo de 3 m con 4 kN en la punta. 2 kN/m, hacia arriba')!.loads, 'of its own sentence alone').toEqual([point(4, 'tip', 'down', false), line(2, 'up')]);
    expect(said('Viga biapoyada de 8 m con 5 kN/m hacia abajo, hacia arriba')).toBeNull();
    expect(said('Viga biapoyada de 8 m, hacia arriba')).toBeNull();
  });

  it.each([
    'Viga biapoyada de 6 m con 10 kN/m en todo el largo', 'Viga biapoyada de 6 m con 10 kN/m a lo largo de toda la viga', 'Simply supported beam of 6 m with 10 kN/m over the full span',
    'Simply supported beam of 6 m with 10 kN/m throughout', 'Viga biapoiada de 6 m com 10 kN/m em todo o vão',
  ])('%s: a load over the whole member is the load', (text) => {
    expect(said(text)).toEqual({ s: 'beam', L: 6, sup: 'stated', sw: null, loads: [line(10, 'down', false)] });
  });

  it.each([
    'Viga biapoyada de 6 m con 10 kN/m en la mitad izquierda', 'Viga biapoyada de 6 m con 10 kN/m en los primeros 2 m', 'Viga biapoyada de 6 m con 10 kN/m en todo el largo menos 1 m',
    'Simply supported beam of 6 m with 10 kN/m over the left half', 'Simply supported beam of 6 m with 10 kN/m over the full span only', 'Simply supported beam of 6 m with 10 kN over the full span',
    'Viga biapoiada de 6 m com 10 kN/m na metade direita', 'Viga biapoiada de 6 m com 10 kN em todo o vão', 'Viga biapoyada de 6 m con 10 kN en el centro en todo el largo',
  ])('%s: a load over part of the member, or a force spread along it, is not read', (text) => {
    expect(said(text)).toBeNull();
  });
});

describe('supports and fixed ends told in other words', () => {
  it.each([
    'Viga de 6 m sobre dos apoyos simples con 10 kN/m', 'Viga de 6 m entre dos apoyos con 10 kN/m', 'A 6 m beam on two supports with 10 kN/m',
    'A 6 m beam, pinned at one end and on a roller at the other, with 10 kN/m', 'Viga de 6 m sobre dois apoios com 10 kN/m',
  ])('%s is simply supported', (text) => {
    expect(said(text)).toEqual({ s: 'beam', L: 6, sup: 'stated', sw: null, loads: [line(10, 'down', false)] });
  });

  it.each([
    'Viga de 6 m sobre tres apoyos con 10 kN/m', 'Viga de 6 m sobre dos apoyos elásticos con 10 kN/m', 'A 6 m beam on three supports with 10 kN/m', 'A 6 m beam fixed at both ends with 10 kN/m',
    'A 6 m beam, pinned at both ends, with 10 kN/m', 'Viga de 6 m sobre três apoios com 10 kN/m', 'Viga biapoyada de 6 m sobre dos apoyos con 10 kN/m',
  ])('%s is not read', (text) => {
    expect(said(text)).toBeNull();
  });

  it('a cantilever is fixed on the left, where the tools put it: said so it is read, said on the right it is not', () => {
    const want = { s: 'cantilever', L: 3, sup: 'stated', sw: null, loads: [line(2, 'down', false)] };
    for (const text of ['Voladizo de 3 m empotrado a la izquierda con 2 kN/m', 'Cantilever of 3 m, fixed at the left end, with 2 kN/m', 'A beam cantilevering 3 m from a wall with 2 kN/m', 'Viga engastada à esquerda e livre à direita de 3 m com 2 kN/m']) expect(said(text), text).toEqual(want);
    for (const text of ['Voladizo de 3 m empotrado a la derecha con 2 kN/m', 'Cantilever of 3 m, fixed at the right end, with 2 kN/m', 'Viga engastada à direita e livre à esquerda de 3 m com 2 kN/m', 'Viga biapoyada de 3 m empotrada a la izquierda con 2 kN/m']) expect(said(text), text).toBeNull();
  });

  it('a point load on a cantilever is read at its tip only', () => {
    expect(said('Voladizo de 3 m con 5 kN donde termina')!.loads).toEqual([point(5, 'tip', 'down', false)]);
    expect(said('A 3 m cantilever with 5 kN at the very end')!.loads).toEqual([point(5, 'tip', 'down', false)]);
    expect(said('A 3 m cantilever with 5 kN down at midspan')).toBeNull();
    expect(said('Voladizo de 3 m con 5 kN en el centro')).toBeNull();
    expect(said('Voladizo de 3 m con 5 kN a 1 m del empotramiento')).toBeNull();
  });
});

describe('numbers in words, halves and units joined by a hyphen', () => {
  it.each([
    ['Viga biapoyada de seis metros con 10 kN/m', 6], ['Voladizo de dos metros y medio con 10 kN/m', 2.5], ['Voladizo de un metro y medio con 10 kN/m', 1.5], ['Voladizo de 2 m y medio con 10 kN/m', 2.5],
    ['A five metre cantilever with 10 kN/m', 5], ['A two and a half metre cantilever with 10 kN/m', 2.5], ['A 10-metre simply supported beam with 10 kN/m', 10],
    ['Balanço de dois metros e meio com 10 kN/m', 2.5], ['Viga biapoiada de seis metros com 10 kN/m', 6],
  ] as const)('%s is %s m long', (text, L) => {
    expect(said(text)!.L).toBe(L);
  });

  it.each([
    'Dos vigas biapoyadas de 6 m con 10 kN/m', 'Voladizo de dos metros y cuarto con 10 kN/m', 'Voladizo de 250 cm y medio con 10 kN/m', 'Viga biapoyada de seis con 10 kN/m',
    'Two simply supported beams of 6 m with 10 kN/m', 'A two and a quarter metre cantilever with 10 kN/m', 'A 6-8 m simply supported beam with 10 kN/m', 'A dozen metre cantilever with 10 kN/m',
    'Duas vigas biapoiadas de 6 m com 10 kN/m', 'Balanço de dois metros e um quarto com 10 kN/m',
  ])('%s is not read', (text) => {
    expect(said(text)).toBeNull();
  });
});

describe('self-weight said bare, and given as a load', () => {
  it('"and self-weight" counts it; a value after it gives the weight as a load, which is not read', () => {
    expect(said('Voladizo de 2 m con 1 kN/m hacia abajo y peso propio')!.sw).toBe(true);
    expect(said('A 2 m cantilever with 3 kN/m downward and self-weight')!.sw).toBe(true);
    expect(said('Viga em balanço de 2 m com 4 kN/m para baixo e peso próprio')!.sw).toBe(true);
    expect(said('Viga biapoyada de 6 m con peso propio de 2 kN/m')).toBeNull();
    expect(said('Simply supported beam of 6 m with a self-weight of 2 kN/m')).toBeNull();
    expect(said('Viga biapoyada de 6 m con 10 kN/m y el doble de peso propio')).toBeNull();
    expect(said('Viga biapoyada de 6 m con 10 kN/m y sin considerar peso propio')!.sw).toBe(false);
    expect(said('Viga biapoyada de 6 m con 10 kN/m y sin considerar')).toBeNull();
  });
});

/**
 * A word put in may make a phrase the reader knows. The article Portuguese puts before self-weight
 * and "entre" before two supports state the same. "No" and "not" right before the words for
 * self-weight state the contrary of them, which is what the sentence then says and how it is read.
 */
const STATES_THE_SAME: Record<string, RegExp> = { o: / o peso próprio/, entre: / entre (dos apoyos|dois apoios) / };
const LEAVES_SELF_WEIGHT_OUT: Record<string, RegExp> = {
  no: / no self[- ]weight/, not: / not including (its own weight|self-weight)/,
  sin: / sin (el |su )?peso propio/, sem: / sem (o |seu )?peso próprio/, without: / without (its |the )?(self[- ]weight|own weight)/,
};

/** The cuts that fall inside "dos metros y medio" or "two and a half": what is left states another length, which its own words do state. */
function cutsInsideAHalf(words: string[]): Set<number> {
  const w = words.map((x) => x.toLowerCase().replace(/[.,;?]$/, '')), inside = new Set<number>();
  w.forEach((word, i) => {
    if ((word === 'y' || word === 'e') && /^(medi[oa]|mei[oa])$/.test(w[i + 1] ?? '')) { inside.add(i); inside.add(i + 1); }
    if (word === 'and' && w[i + 1] === 'a' && w[i + 2] === 'half') { inside.add(i); inside.add(i + 1); inside.add(i + 2); }
  });
  return inside;
}

const FOREIGN = ['no', 'not', 'nunca', 'otra', 'another', 'izquierda', 'left', 'derecha', 'right', 'triangular', 'kip', 'aproximadamente', 'about', 'o', 'or', 'ou', 'cada', 'entre', 'between', 'momento', 'pórtico', '3d', '-', 'x', '7', 'mitad', 'half', 'metade', 'solo', 'only', 'salvo', 'except', 'menos', 'horizontal', 'tres', 'three',
  'sin', 'sem', 'without', 'doble', 'double', 'parcial', 'partial', 'casi', 'almost', 'maybe', 'ni', 'nor', 'excepto', 'primer', 'first', 'second', '→', 'lateral',
  // Made of two words the reader knows, written as one: a word ends where its letters end.
  'ya', 'dela', 'ala', 'conla', 'ofthe'];

describe('every word has to be known: a word the reader does not know leaves the request unread', () => {
  it('the requests the reader reads are enough to try it on', () => {
    expect(read.length).toBeGreaterThan(100);
  });

  it.each(FOREIGN)('%s, put between any two words of any request that is read', (word) => {
    const wrong: string[] = [];
    let same = 0, contrary = 0;
    for (const c of read as ReferenceCase[]) {
      const words = c.text.split(' '), want = inReferenceTerms(readRequest(c.text)!);
      for (let at = 0; at <= words.length; at++) {
        const text = [...words.slice(0, at), word, ...words.slice(at)].join(' ');
        const got = readRequest(text);
        if (!got) continue;
        const now = inReferenceTerms(got);
        if (STATES_THE_SAME[word]?.test(text) && sameReading(now, want)) same++;
        else if (LEAVES_SELF_WEIGHT_OUT[word]?.test(text) && want.sw === true && now.sw === false && sameReading({ ...now, sw: true }, want)) contrary++;
        else wrong.push(text);
      }
    }
    expect(wrong).toEqual([]);
    expect([same > 0, contrary > 0]).toEqual([word in STATES_THE_SAME, word in LEAVES_SELF_WEIGHT_OUT]);
  });

  it('"no self-weight" made by a word put in is read as what it says', () => {
    expect(readRequest('A 2 m cantilever with 3 kN/m downward and self-weight')!.selfWeight!.value).toBe(true);
    expect(readRequest('A 2 m cantilever with 3 kN/m downward and no self-weight')!.selfWeight!.value).toBe(false);
  });

  it.each(['.', '?', ';'])('a %s put between any two words leaves the request unread or stating the same; a sense it parts from its load is no longer written, never another', (mark) => {
    const changed: string[] = [];
    for (const c of read as ReferenceCase[]) {
      const words = c.text.split(' '), want = inReferenceTerms(readRequest(c.text)!);
      for (let at = 1; at < words.length; at++) {
        const text = [...words.slice(0, at), mark, ...words.slice(at)].join(' ');
        const got = readRequest(text);
        if (!got) continue;
        const now = inReferenceTerms(got);
        const same = now.s === want.s && now.L === want.L && now.sup === want.sup && now.sw === want.sw && now.loads.length === want.loads.length
          && now.loads.every((l) => want.loads.some((w) => w.k === l.k && w.v === l.v && w.at === l.at && (l.dirSaid ? w.dirSaid && w.dir === l.dir : l.dir === 'down')));
        if (!same) changed.push(text);
      }
    }
    expect(changed).toEqual([]);
  });

  it('a request cut short at any word is unread, or states what its own words state', () => {
    // "A 2 m beam" cut from "a 2 m beam, cantilevered" is a beam: its own words say no more.
    const CANTILEVERED = /(en voladizo|en ménsula|em balanço|cantilevered)/i;
    for (const c of read as ReferenceCase[]) {
      const words = c.text.split(' '), half = cutsInsideAHalf(words);
      for (let keep = 1; keep < words.length; keep++) {
        if (half.has(keep)) continue;
        const kept = words.slice(0, keep).join(' ');
        const got = readRequest(kept);
        if (!got) continue;
        const want = inReferenceTerms(readRequest(c.text)!);
        const cut = inReferenceTerms(got);
        const structure = CANTILEVERED.test(c.text) && !CANTILEVERED.test(kept) && !/(voladizo|ménsula|balanço|cantilever)/i.test(kept) ? 'beam' : want.s;
        expect(cut.s === structure && cut.L === want.L, kept).toBe(true);
        expect(cut.loads.every((l) => want.loads.some((w) => w.k === l.k && w.v === l.v && w.at === l.at)), words.slice(0, keep).join(' ')).toBe(true);
      }
    }
  });
});
