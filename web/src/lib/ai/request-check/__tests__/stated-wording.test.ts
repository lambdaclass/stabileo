import { describe, expect, it } from 'vitest';
import { readRequest } from '../stated';
import { inReferenceTerms } from './measure';

/**
 * The ways of wording a request that the second independent set left unread, each as a rule with
 * the sentences it must still leave alone: one word away from a request, and not one.
 */

const said = (text: string) => { const r = readRequest(text); return r && inReferenceTerms(r); };
const line = (v: number, dir: 'down' | 'up' = 'down', dirSaid = true) => ({ k: 'line', v, dir, dirSaid, at: 'span' });
const point = (v: number, at: 'tip' | 'mid', dir: 'down' | 'up' = 'down', dirSaid = true) => ({ k: 'point', v, dir, dirSaid, at });
const beam = (L: number, loads: unknown[], sw: boolean | null = null, sup: 'stated' | 'assumed' = 'stated') => ({ s: 'beam', L, sup, sw, loads });
const cantilever = (L: number, loads: unknown[], sw: boolean | null = null) => ({ s: 'cantilever', L, sup: 'stated', sw, loads });

describe('a sense said with a participle, or drawn as an arrow', () => {
  it.each([
    ['Viga biapoyada de 3 m con 2 kN/m dirigidos hacia abajo', beam(3, [line(2)])],
    ['Voladizo de 2 m con 9 kN en la punta apuntando para arriba', cantilever(2, [point(9, 'tip', 'up')])],
    ['A 3 m cantilever with 1 kN/m acting straight down', cantilever(3, [line(1)])],
    ['Viga biapoiada de 4 m com 5 kN no centro apontando para baixo', beam(4, [point(5, 'mid')])],
    ['Simply supported beam of 5 m, 3 kN/m ↑', beam(5, [line(3, 'up')])],
    ['Balanço de 2 m com 4 kN ↓ na ponta', cantilever(2, [point(4, 'tip')])],
  ])('%s', (text, stated) => {
    expect(said(text)).toEqual(stated);
  });

  it.each([
    'Viga biapoyada de 3 m con 2 kN/m dirigidos',
    'Viga biapoyada de 3 m con 2 kN/m dirigidos hacia adentro',
    'A 3 m cantilever with 1 kN/m acting sideways',
    'A 3 m cantilever with 1 kN/m acting',
    'Simply supported beam of 5 m, 3 kN/m →',
    'Simply supported beam of 5 m, 3 kN/m ←',
    'Simply supported beam of 5 m, 3 kN/m ↑ ↓',
    'Simply supported beam of 5 m, 3 kN/m ↗',
    'Balanço de 2 m com 4 kN ↓ na ponta ↑',
  ])('%s is not read', (text) => {
    expect(said(text)).toBeNull();
  });
});

describe('a sense that is not of the load, or that no load takes', () => {
  it.each([
    'Draw up a simply supported beam of 6 m with 10 kN/m',
    'Put up a 6 m simply supported beam with 10 kN/m',
    'Build up a 3 m cantilever with 2 kN/m',
    'A 3 m cantilever. Put down 2 kN/m',
    'Voladizo de 3 m con 2 kN/m, aplicá hacia arriba',
    'Viga biapoyada de 6 m con 10 kN/m y carga hacia arriba',
    'Balanço de 3 m com 2 kN/m, aplique para cima',
    'A 3 m cantilever. Apply downward 2 kN/m upward',
    'A 3 m cantilever. Apply downward 2 kN/m and 4 kN at the tip, both loads act upward',
    'Voladizo de 3 m. Aplicá hacia abajo 2 kN/m y 4 kN en la punta, ambas cargas actúan hacia arriba',
  ])('%s is not read', (text) => {
    expect(said(text)).toBeNull();
  });

  it.each([
    ['A 3 m cantilever. Apply downward 2 kN/m and 4 kN at the tip, both loads act downward', cantilever(3, [line(2), point(4, 'tip')])],
    ['A 3 m cantilever. Apply downward 2 kN/m and upward 4 kN at the tip', cantilever(3, [line(2), point(4, 'tip', 'up')])],
    ['Voladizo de 3 m con 2 kN/m, hacia arriba', cantilever(3, [line(2, 'up')])],
    ['Set up a 3 m cantilever with 2 kN/m', cantilever(3, [line(2, 'down', false)])],
  ])('%s', (text, stated) => {
    expect(said(text)).toEqual(stated);
  });
});

describe('self-weight left out or counted, in the words for it', () => {
  it.each([
    ['Sin contar el peso propio, voladizo de 2 m con 1 kN/m hacia abajo', false],
    ['Voladizo de 2 m con 1 kN/m hacia abajo, ignorando su peso propio', false],
    ['Voladizo de 2 m con 1 kN/m hacia abajo, peso propio despreciado', false],
    ['Voladizo de 2 m con 1 kN/m hacia abajo, más el peso propio', true],
    ['Voladizo de 2 m con 1 kN/m hacia abajo, peso propio considerado', true],
    ['Disregard the self-weight. A 2 m cantilever with 1 kN/m downward', false],
    ['A 2 m cantilever with 1 kN/m downward, not counting its own weight', false],
    ['A 2 m cantilever with 1 kN/m downward, self-weight excluded', false],
    ['A 2 m cantilever with 1 kN/m downward, counting its own weight', true],
    ['Balanço de 2 m com 1 kN/m para baixo, desconsiderando o peso próprio', false],
    ['Balanço de 2 m com 1 kN/m para baixo, contando o seu peso próprio', true],
  ])('%s', (text, counted) => {
    expect(said(text)).toEqual(cantilever(2, [line(1)], counted));
  });

  it('a word that leaves something out is known only with the self-weight it leaves out', () => {
    for (const text of [
      'Ignorá la carga. Voladizo de 2 m con 1 kN/m hacia abajo',
      'Voladizo de 2 m con 1 kN/m hacia abajo, despreciando',
      'Disregard the tip. A 2 m cantilever with 1 kN/m downward',
      'A 2 m cantilever with 1 kN/m downward, not counting',
      'Despreze o balanço de 2 m com 1 kN/m para baixo',
      'Sin contar el peso propio ni el voladizo de 2 m con 1 kN/m hacia abajo',
    ]) expect(said(text), text).toBeNull();
  });

  it('no negation is read into it: denied, the sentence is left unread', () => {
    for (const text of [
      'No ignores el peso propio. Voladizo de 2 m con 1 kN/m hacia abajo',
      'Never disregard the self-weight. A 2 m cantilever with 1 kN/m downward',
      'Do not consider self-weight. A 2 m cantilever with 1 kN/m downward',
      'A 2 m cantilever with 1 kN/m downward, not excluding its own weight',
      'Não despreze o peso próprio. Balanço de 2 m com 1 kN/m para baixo',
    ]) expect(said(text), text).toBeNull();
  });

  it('said both ways, or with something else left out with it, it is not read', () => {
    expect(said('Voladizo de 2 m con 1 kN/m hacia abajo, con peso propio, sin contar el peso propio')).toBeNull();
    expect(said('Ignore self-weight and the load and draw a 2 m cantilever with 1 kN/m downward')).toBeNull();
    expect(said('Despreciá el peso propio y la carga. Voladizo de 2 m con 1 kN/m hacia abajo')).toBeNull();
  });
});

describe('a value that is the weight itself is neither the switch nor a load to add', () => {
  it.each([
    'Viga biapoyada de 6 m con peso propio de 2 kN/m',
    'Viga biapoyada de 6 m con peso propio 2 kN/m hacia abajo',
    'Viga biapoyada de 6 m con peso propio: 2 kN/m hacia abajo',
    'Viga biapoyada de 6 m con peso propio = 2 kN/m',
    'Viga biapoyada de 6 m con 2 kN/m de peso propio',
    'Viga biapoyada de 6 m con 2 kN/m hacia abajo de peso propio',
    'Viga biapoyada de 6 m incluyendo el peso propio de 2 kN/m',
    'Simply supported beam of 6 m with a self-weight of 2 kN/m',
    'Simply supported beam of 6 m with 2 kN/m of self-weight',
    'Simply supported beam of 6 m, self-weight: 2 kN/m downward',
    'Viga biapoiada de 6 m com peso próprio de 2 kN/m',
    'Viga biapoiada de 6 m com 2 kN/m de peso próprio',
  ])('%s is not read', (text) => {
    expect(said(text)).toBeNull();
  });

  it.each([
    ['Viga biapoyada de 6 m sin peso propio con 2 kN/m hacia abajo', false],
    ['Viga biapoyada de 6 m con peso propio y 2 kN/m hacia abajo', true],
    ['Viga biapoyada de 6 m con peso propio, 2 kN/m hacia abajo', true],
    ['Viga biapoyada de 6 m con 2 kN/m hacia abajo con peso propio', true],
    ['Viga biapoyada de 6 m con 2 kN/m hacia abajo sin peso propio', false],
    ['Simply supported beam of 6 m without self-weight with 2 kN/m downward', false],
    ['Viga biapoiada de 6 m sem peso próprio com 2 kN/m para baixo', false],
  ])('%s: the weight and the load are two things', (text, counted) => {
    expect(said(text)).toEqual(beam(6, [line(2)], counted));
  });
});

describe('the span and the loads by their symbols', () => {
  it.each([
    ['Viga biapoyada, L = 4 m, q = 2 kN/m hacia abajo', beam(4, [line(2)])],
    ['Viga biapoyada con L=4 m y q=2 kN/m hacia abajo', beam(4, [line(2)])],
    ['Cantilever, L = 2500 mm, P = 3 kN down at the tip', cantilever(2.5, [point(3, 'tip')])],
    ['Viga biapoyada. Luz: 4 m. Carga: 2 kN/m hacia abajo', beam(4, [line(2)])],
  ])('%s', (text, stated) => {
    expect(said(text)).toEqual(stated);
  });

  it.each([
    'Viga L de 4 m con 2 kN/m hacia abajo',
    'Viga biapoyada, L 4 m, q = 2 kN/m hacia abajo',
    'Viga biapoyada, L = 4 kN/m',
    'Viga biapoyada, L = 4 m, q = 2 kN hacia abajo',
    'Viga biapoyada, L = 4 m, P = 2 kN/m hacia abajo',
    'Viga biapoyada, L = 4 m, L = 5 m, q = 2 kN/m hacia abajo',
    'Viga biapoyada, L = 4 m, h = 2 m, q = 2 kN/m hacia abajo',
    'Viga biapoyada, L = 4 m, M = 2 kNm',
    'Viga biapoyada, 2L = 4 m, q = 2 kN/m hacia abajo',
    'Viga biapoyada, L = 4 m, q = 2 kN/m hacia abajo: no',
  ])('%s is not read', (text) => {
    expect(said(text)).toBeNull();
  });
});

describe('millimetres, centimetres and newtons are read to the last digit', () => {
  it.each([
    ['Viga biapoyada de 4800 mm con 6 kN/m hacia abajo', 4.8, 6],
    ['Viga biapoyada de 120 cm con 750 N/m hacia abajo', 1.2, 0.75],
    ['Viga biapoyada de 5500 mm con 1100 N/m hacia abajo', 5.5, 1.1],
    ['Viga biapoyada de 330 cm con 300 N/m hacia abajo', 3.3, 0.3],
    ['Viga biapoyada de 7 m con 4700 N/m hacia abajo', 7, 4.7],
  ])('%s', (text, length, load) => {
    const got = said(text)!;
    expect(got.L).toBe(length);
    expect(got.loads[0]!.v).toBe(load);
  });

  it.each(['10 N/mm', '10 N/cm', '10 kN/mm', '10 N·m', '10 Nm', '10 N/m²', '10 N/m2', '10 daN/m', '10 MN/m', '10 t/m', '10 kg/m', '10 lb/ft', '10 kip/ft'])('a load written %s is not read', (load) => {
    expect(said(`Viga biapoyada de 6 m con ${load} hacia abajo`)).toBeNull();
  });

  it.each(['6 ft', '6 in', '6 km', '6 dm', '6 µm', '6 m²', '6 m2', '6 mm²', '600 cm³'])('a length written %s is not read', (length) => {
    expect(said(`Viga biapoyada de ${length} con 10 kN/m hacia abajo`)).toBeNull();
  });
});

describe('the place of a point load as an adjective goes with the load, not with the beam', () => {
  it.each([
    ['Viga biapoyada de 6 m con una puntual central de 10 kN hacia abajo', beam(6, [point(10, 'mid')])],
    ['Viga biapoyada de 6 m con una carga de 10 kN centrada, hacia abajo', beam(6, [point(10, 'mid')])],
    ['A 6 m simply supported beam with a midspan point load of 10 kN downward', beam(6, [point(10, 'mid')])],
    ['A 6 m simply supported beam with a 10 kN downward central load', beam(6, [point(10, 'mid')])],
    ['A 2 m cantilever with a tip force of 10 kN downward', cantilever(2, [point(10, 'tip')])],
    ['A 2 m cantilever with a 10 kN tip load, downward', cantilever(2, [point(10, 'tip')])],
    ['Viga biapoiada de 6 m com uma carga pontual central de 10 kN para baixo', beam(6, [point(10, 'mid')])],
    ['A 6 m simply supported beam with 10 kN down halfway along it', beam(6, [point(10, 'mid')])],
    ['Viga biapoyada de 6 m con 10 kN hacia abajo en el punto medio de la viga', beam(6, [point(10, 'mid')])],
  ])('%s', (text, stated) => {
    expect(said(text)).toEqual(stated);
  });

  it.each([
    'Viga central de 6 m con 10 kN hacia abajo',
    'Viga de 6 m central con 10 kN hacia abajo',
    'Viga biapoyada central de 6 m con una carga de 10 kN hacia abajo',
    'Central simply supported beam of 6 m with 10 kN downward',
    'A midspan simply supported beam of 6 m with 10 kN downward',
    'Tip cantilever of 2 m with 10 kN downward',
    'A 2 m cantilever tip with 10 kN downward',
    'A 6 m simply supported beam with a tip load of 10 kN downward',
    'A 2 m cantilever with a central load of 10 kN downward',
    'A 6 m simply supported beam with a central load of 10 kN/m downward',
    'A 6 m simply supported beam with a non-central load of 10 kN downward',
    'A 6 m simply supported beam with a central and a tip load of 10 kN downward',
    'A 6 m simply supported beam with 10 kN down halfway to the support',
    'A 6 m simply supported beam with 10 kN down halfway between the centre and the support',
    'Viga biapoyada de 6 m con 10 kN hacia abajo en la mitad izquierda',
    'Viga biapoyada de 6 m con 10 kN/m hacia abajo en la mitad de la viga',
  ])('%s is not read', (text) => {
    expect(said(text)).toBeNull();
  });
});

describe('a beam said to be cantilevered', () => {
  it.each([
    ['Viga de 3 m en voladizo con 2 kN/m hacia abajo', cantilever(3, [line(2)])],
    ['Una viga de 3 m en ménsula con 5 kN hacia abajo en su extremo libre', cantilever(3, [point(5, 'tip')])],
    ['A cantilevered 3 m beam with 2 kN/m downward', cantilever(3, [line(2)])],
    ['Uma viga de 3 m em balanço com 2 kN/m para baixo', cantilever(3, [line(2)])],
  ])('%s', (text, stated) => {
    expect(said(text)).toEqual(stated);
  });

  it('the words it was read from are the two', () => {
    expect(readRequest('Viga de 3 m en voladizo con 2 kN/m hacia abajo')!.structure).toEqual({ value: 'cantilever', from: 'Viga en voladizo' });
  });

  it.each([
    'Viga biapoyada de 3 m en voladizo con 2 kN/m hacia abajo',
    'Voladizo de 3 m en voladizo con 2 kN/m hacia abajo',
    'Viga de 3 m en voladizo y en ménsula con 2 kN/m hacia abajo',
    'Viga de 3 m en doble voladizo con 2 kN/m hacia abajo',
    'Viga de 3 m con 1 m en voladizo y 2 kN/m hacia abajo',
    'Viga de 3 m en voladizo con 5 kN hacia abajo en el centro',
    'Viga de 3 m sin voladizo con 2 kN/m hacia abajo',
    'Viga de 3 m no en voladizo con 2 kN/m hacia abajo',
    'Viga continua de 3 m en voladizo con 2 kN/m hacia abajo',
  ])('%s is not read', (text) => {
    expect(said(text)).toBeNull();
  });
});

describe('one sense said beside the verb the loads share', () => {
  it('said first, it is that of every load that names none', () => {
    expect(said('Voladizo de 3 m. Hacia abajo van 4 kN/m repartidos y 1 kN en la punta')).toEqual(cantilever(3, [line(4), point(1, 'tip')]));
    expect(said('Voladizo de 3 m. Hacia arriba actúan 4 kN/m y 1 kN en la punta')).toEqual(cantilever(3, [line(4, 'up'), point(1, 'tip', 'up')]));
    expect(said('Balanço de 3 m. Para cima atuam 4 kN/m e 1 kN na ponta')).toEqual(cantilever(3, [line(4, 'up'), point(1, 'tip', 'up')]));
  });

  it('of a single load it is its sense; "both" still needs two', () => {
    expect(said('Voladizo de 3 m. Hacia arriba van 4 kN/m')).toEqual(cantilever(3, [line(4, 'up')]));
    expect(said('Voladizo de 3 m con 4 kN/m. Ambas actúan hacia arriba')).toBeNull();
  });

  it('the verb with no sense beside it says nothing more than the loads do', () => {
    expect(said('En un voladizo de 3 m actúan 4 kN/m hacia abajo')).toEqual(cantilever(3, [line(4)]));
    expect(said('En un voladizo de 3 m actúan 4 kN/m')).toEqual(cantilever(3, [line(4, 'down', false)]));
  });

  it.each([
    'Voladizo de 3 m. Hacia abajo y hacia arriba van 4 kN/m y 1 kN en la punta',
    'Voladizo de 3 m. Hacia abajo van 4 kN/m y hacia arriba 1 kN en la punta',
    'Voladizo de 3 m. Hacia abajo no van 4 kN/m y 1 kN en la punta',
    'Voladizo de 3 m. Hacia abajo van 4 kN/m y 1 kN en la punta. Hacia arriba actúan',
    'Voladizo de 3 m. Hacia un costado van 4 kN/m y 1 kN en la punta',
    'Voladizo de 3 m. Ambas van 4 kN/m y 1 kN en la punta',
  ])('%s is not read', (text) => {
    expect(said(text)).toBeNull();
  });
});

describe('pushing and pulling say a load only with their sense', () => {
  it('with the sense right after, it is that of the load that follows', () => {
    expect(said('Voladizo de 2 m, en el extremo libre tirá para arriba con 8 kN')).toEqual(cantilever(2, [point(8, 'tip', 'up')]));
    expect(said('A 2 m cantilever. Push down with 8 kN at the tip')).toEqual(cantilever(2, [point(8, 'tip')]));
    expect(said('Balanço de 2 m. Puxe para cima com 8 kN na ponta')).toEqual(cantilever(2, [point(8, 'tip', 'up')]));
  });

  it.each([
    'Voladizo de 2 m, en el extremo libre tirá con 8 kN',
    'Voladizo de 2 m, en el extremo libre tirá con 8 kN para arriba',
    'A 2 m cantilever. Push with 8 kN at the tip',
    'A 2 m cantilever. Push it over with 8 kN at the tip',
    'A 2 m cantilever. Pull sideways with 8 kN at the tip',
    'A 2 m cantilever. Do not pull up with 8 kN at the tip',
    'Balanço de 2 m. Puxe com 8 kN na ponta',
  ])('%s is not read', (text) => {
    expect(said(text)).toBeNull();
  });
});

describe('the kind of load by its adjective alone, and the supports by their parts', () => {
  it.each([
    ['Voladizo de 2 m con una puntual de 12 kN hacia abajo en la punta', cantilever(2, [point(12, 'tip')])],
    ['Voladizo de 2 m con 3 kN/m repartidos hacia abajo', cantilever(2, [line(3)])],
    ['Balanço de 2 m com 3 kN/m distribuídos para baixo', cantilever(2, [line(3)])],
    ['Viga de 5 m con dos apoyos simples y 3 kN/m hacia abajo', beam(5, [line(3)])],
    ['Viga con dos apoyos simples separados 5 m y 3 kN/m hacia abajo', beam(5, [line(3)])],
    ['Span 5 m, pin and roller. Draw the beam with 3 kN/m downward', beam(5, [line(3)])],
    ['Viga de 5 m com dois apoios simples e 3 kN/m para baixo', beam(5, [line(3)])],
  ])('%s', (text, stated) => {
    expect(said(text)).toEqual(stated);
  });

  it.each([
    'Voladizo de 2 m con una puntual de 12 kN/m hacia abajo',
    'Voladizo de 2 m con 3 kN repartidos hacia abajo en la punta',
    'Voladizo de 2 m con dos puntuales de 12 kN hacia abajo en la punta',
    'Viga de 5 m con tres apoyos simples y 3 kN/m hacia abajo',
    'Viga de 5 m con 3 apoyos simples y 3 kN/m hacia abajo',
    'Viga de 5 m con dos apoyos empotrados y 3 kN/m hacia abajo',
    'Viga de 5 m con dos apoyos simples y un empotramiento, 3 kN/m hacia abajo',
    'Viga con apoyos simples separados 5 m y 3 kN/m hacia abajo',
    'Viga con dos apoyos simples separados y 3 kN/m hacia abajo',
    'Span 5 m, pin and pin. Draw the beam with 3 kN/m downward',
    'Span 5 m, pin, roller and roller. Draw the beam with 3 kN/m downward',
    'Span 5 m, fixed and roller. Draw the beam with 3 kN/m downward',
  ])('%s is not read', (text) => {
    expect(said(text)).toBeNull();
  });
});

describe('a request made as a question, with a frame around it or with another verb', () => {
  it.each([
    '¿Me hacés una viga biapoyada de 4 m con 2 kN/m hacia abajo?',
    '¿Me dibujás una viga biapoyada de 4 m con 2 kN/m hacia abajo?',
    'Por ejemplo, una viga biapoyada de 4 m con 2 kN/m hacia abajo',
    'Para el ejemplo necesito una viga biapoyada de 4 m con 2 kN/m hacia abajo',
    'Can I have a 4 m simply supported beam with 2 kN/m downward?',
    "I'd like a 4 m simply supported beam with 2 kN/m downward",
    'For example, a 4 m simply supported beam taking 2 kN/m downward',
    'A 4 m simply supported beam subjected to 2 kN/m downward',
    'Por exemplo, uma viga biapoiada de 4 m com 2 kN/m para baixo',
    'Uma viga biapoiada de 4 m submetida a 2 kN/m para baixo',
  ])('%s', (text) => {
    expect(said(text)).toEqual(beam(4, [line(2)]));
  });

  it.each([
    '¿Me revisás una viga biapoyada de 4 m con 2 kN/m hacia abajo?',
    '¿No me hacés una viga biapoyada de 4 m con 2 kN/m hacia abajo?',
    '¿Me hacés otra viga biapoyada de 4 m con 2 kN/m hacia abajo?',
    'Por ejemplo, ¿aguanta una viga biapoyada de 4 m con 2 kN/m hacia abajo?',
    'Can I get away with a 4 m simply supported beam with 2 kN/m downward?',
    'Can I trust a 4 m simply supported beam with 2 kN/m downward?',
    'Can a 4 m simply supported beam take 2 kN/m downward?',
    "I'd like to know if a 4 m simply supported beam takes 2 kN/m downward",
    'Is a 4 m simply supported beam taking 2 kN/m downward safe?',
    'A 4 m simply supported beam not subjected to 2 kN/m downward',
    'Uma viga biapoiada de 4 m submetida a 2 kN/m para baixo resiste?',
  ])('%s is not read', (text) => {
    expect(said(text)).toBeNull();
  });
});

describe('the spaces between words', () => {
  it('several spaces, a tab or a line break between two words read as one space', () => {
    const plain = said('Viga simplemente apoyada de 6 m con 10 kN/m hacia abajo en toda la luz');
    expect(plain).toEqual(beam(6, [line(10)]));
    expect(said('Viga  simplemente\napoyada de 6 m con 10 kN/m hacia\tabajo en   toda la   luz')).toEqual(plain);
    expect(readRequest('Viga  simplemente\napoyada de 6 m con 10 kN/m hacia\tabajo')!.supports!.from).toBe('simplemente apoyada');
  });

  it('none between two words is not one: the two are then a word the reader does not know', () => {
    expect(said('Viga simplementeapoyada de 6 m con 10 kN/m hacia abajo')).toBeNull();
    expect(said('Viga biapoyada de 6 m con 10 kN/m haciaabajo')).toBeNull();
    expect(said('Vigabiapoyada de 6 m con 10 kN/m hacia abajo')).toBeNull();
  });
});

describe('"load" is a word only beside a value', () => {
  it('with a sense right after it, as a noun or as the verb it is without its accent, the sense is that of the loads that follow', () => {
    expect(said('Voladizo de 3 m. Cargá hacia abajo 2 kN/m y 4 kN en la punta')).toEqual(cantilever(3, [line(2), point(4, 'tip')]));
    expect(said('Voladizo de 3 m con una carga hacia arriba de 2 kN/m y 4 kN en la punta')).toEqual(cantilever(3, [line(2, 'up'), point(4, 'tip', 'up')]));
  });

  it('read beside the value it names, and not as a thing of its own', () => {
    expect(said('Viga biapoyada de 4 m con una carga de 2 kN/m hacia abajo')).toEqual(beam(4, [line(2)]));
    expect(said('Viga biapoyada de 4 m con 2 kN/m hacia abajo y la carga')).toBeNull();
    expect(said('Viga biapoyada de 4 m con 2 kN/m hacia abajo. La carga')).toBeNull();
    expect(said('A 4 m simply supported beam with 2 kN/m downward and a load')).toBeNull();
    expect(said('A 4 m simply supported beam, the load, with 2 kN/m downward')).toBeNull();
  });
});
