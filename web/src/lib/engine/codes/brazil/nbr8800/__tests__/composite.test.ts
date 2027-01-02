import { describe, expect, it } from 'vitest';
import { nbrCompositeRows, type NbrCompositeDemand } from '../composite';
import { beamStrength, leastInteraction, slabShear, studStrength, type BeamSpec } from '../composite-beam';
import { columnStrength, creepMoment, wallClass } from '../composite-column';
import { linearMoment, plasticMoment, sectionStrips } from '../composite-section';
import { homogenised } from '../composite-service';
import { E_STEEL } from '../composite-column';
import { chiOf } from '../section';

const plates = 2 * 0.15 * 0.0107 + 0.0071 * 0.2786;
const ipe = { kind: 'I' as const, b: 0.15, h: 0.3, tw: 0.0071, tf: 0.0107, a: plates, iy: 8.0e-5, iz: 6.0e-6, fy: 250, fu: 400, rolled: true };
const slab: BeamSpec = { kind: 'beam', fc: 25, bEff: 1.5, tc: 0.12 };
const tube = (b: number, t: number, fy = 350) => ({ kind: 'RHS' as const, b, h: b, t, a: b * b - (b - 2 * t) ** 2, iy: (b ** 4 - (b - 2 * t) ** 4) / 12, iz: (b ** 4 - (b - 2 * t) ** 4) / 12, fy, fu: 450 });
const at = (d: Partial<NbrCompositeDemand>): NbrCompositeDemand => ({ n: 0, vStrong: 0, vWeak: 0, mStrong: 0, mWeak: 0, comboName: 'U', x: 0, ...d });
const pick = (rows: ReturnType<typeof nbrCompositeRows>, key: string) => rows.find((r) => r.titleKey === `check.composite.${key}`);

describe('NBR 8800:2024 Annex L', () => {
  it('complete interaction with the axis in the slab', () => {
    const T = plates * 250e3 / 1.1, a = T / (0.85 * 25e3 / 1.4 * 1.5), b = beamStrength(ipe, slab);
    expect(b.pnaInSlab).toBe(true);
    expect(b.a).toBeCloseTo(a, 6);
    expect(b.Mrd).toBeCloseTo(T * (0.15 + 0.12 - a / 2), 3);
  });

  it('above fck 40 the slab stress takes ηc', () => {
    expect(beamStrength(ipe, { ...slab, fc: 60 }).fcd).toBeCloseTo(Math.cbrt(40 / 60) * 60 / 1.4, 6);
  });

  it('partial interaction puts the axis in the top flange, by hand', () => {
    const studs = { count: 8, d: 0.019, fu: 415 }, b = beamStrength(ipe, { ...slab, studs });
    const A = Math.PI * 19 ** 2 / 4, Ec = 0.85 * 5600 * 5;
    const Q = Math.min(0.5 * A * Math.sqrt(25 * Math.round(Ec)), 0.75 * A * 415) / 1250;
    expect(b.Qrd).toBeCloseTo(Q, 6);
    const fyd = 250e3 / 1.1, C = 8 * Q, T = plates * fyd, Cad = (T - C) / 2, y = Cad / (0.15 * fyd), a = C / (0.85 * 25e3 / 1.4 * 1.5);
    expect(y).toBeLessThan(0.0107);
    expect(b.Mrd).toBeCloseTo(T * 0.15 + C * (0.12 - a / 2) - 2 * Cad * y / 2, 2);
  });

  it('a deck lifts the slab and lowers the studs', () => {
    const studs = { count: 60, d: 0.019, fu: 415 }, deck = { hF: 0.075, ribs: 'perpendicular' as const, perRib: 2 };
    const A = Math.PI * 19 ** 2 / 4;
    expect(studStrength(studs, 25, deck)).toBeCloseTo(0.85 * 0.6 * A * 415 / 1250, 6);
    const T = plates * 250e3 / 1.1;
    expect(beamStrength(ipe, { ...slab, studs, deck }).Mrd - beamStrength(ipe, { ...slab, studs }).Mrd).toBeCloseTo(T * 0.075, 3);
  });

  describe('over precast concrete forms (L.2.7)', () => {
    const studs = { count: 60, d: 0.019, fu: 415, h: 0.1 }, over: BeamSpec = { ...slab, tc: 0.08, studs, precast: { h: 0.06 }, asT: 4e-4, construction: 'shored' };
    const rowsOf = (spec: BeamSpec, shape = ipe) => nbrCompositeRows(shape, spec, { L: 8, Lb: 1 }, [at({ mStrong: 100 })]);

    it('the form gives height, and only the concrete over it works', () => {
      const T = plates * 250e3 / 1.1, a = T / (0.85 * 25e3 / 1.4 * 1.5);
      expect(a).toBeLessThan(0.08);
      expect(beamStrength(ipe, over).Mrd).toBeCloseTo(T * (0.15 + 0.06 + 0.08 - a / 2), 3);
      expect(beamStrength(ipe, over).Mrd - beamStrength(ipe, { ...over, precast: undefined }).Mrd).toBeCloseTo(T * 0.06, 3);
      const whole = beamStrength(ipe, { ...over, precast: undefined, tc: 0.14 });
      expect(beamStrength(ipe, over).Mrd).toBeLessThanOrEqual(whole.Mrd + 1e-9);
      expect(beamStrength({ ...ipe, fy: 450 }, { ...over, bEff: 0.6 }).Fhd).toBeCloseTo(0.85 * 25e3 / 1.4 * 0.6 * 0.08, 6);
    });

    it('its studs stand in cast concrete, with the strength of a solid slab', () => {
      expect(beamStrength(ipe, over).Qrd).toBe(beamStrength(ipe, { ...over, precast: undefined }).Qrd);
    });

    it('the elastic section by hand, the form left out', () => {
      const h = homogenised(ipe, over), n = E_STEEL / (0.85 * 5600 * 5), w = 1.5 / n, A = w * 0.08, yc = 0.3 + 0.06 + 0.04, y = (plates * 0.15 + A * yc) / (plates + A);
      expect(y).toBeLessThan(0.36);
      expect(h.bottom).toBeCloseTo(y, 9);
      expect(h.I).toBeCloseTo(8e-5 + plates * (y - 0.15) ** 2 + w * 0.08 ** 3 / 12 + A * (yc - y) ** 2, 12);
    });

    it('asks the flange for the form and its studs, and 140 mm', () => {
      expect(pick(rowsOf(over), 'precastFlange')).toMatchObject({ demand: 140, capacity: 150, status: 'ok' });
      expect(pick(rowsOf({ ...over, precast: { h: 0.075 }, studs: { ...studs, d: 0.0265 } }), 'precastFlange')).toMatchObject({ demand: 141.5 });
      expect(pick(rowsOf(over, { ...ipe, b: 0.1 }), 'precastFlange')!.status).toBe('fail');
    });

    it('asks the stud to pass the form, to be four diameters long and to keep 10 mm over it', () => {
      const stud = (h: number | undefined) => { const rows = rowsOf({ ...over, studs: { ...studs, h } }); return [pick(rows, 'precastStud')!.status, pick(rows, 'studLength')?.status]; };
      expect(stud(0.1)).toEqual(['ok', 'ok']);
      expect(stud(undefined)).toEqual(['notVerified', undefined]);
      expect(stud(0.055)).toEqual(['fail', 'fail']);
      expect(stud(0.06)).toEqual(['fail', 'fail']);
      expect(stud(0.07)).toEqual(['notVerified', 'fail']);
      expect(stud(0.0785)).toEqual(['notVerified', 'nearLimit']);
      expect(stud(0.08)).toEqual(['ok', 'ok']);
      expect(stud(0.135)).toEqual(['ok', 'fail']);
    });

    it('refuses a form thicker than 75 mm, and asks nothing of a slab without one', () => {
      expect(rowsOf({ ...over, precast: { h: 0.08 } })).toMatchObject([{ clause: 'L.2.7-a', status: 'unsupported', ratio: null }]);
      const plain = rowsOf({ ...over, precast: undefined, studs: { count: 60, d: 0.019, fu: 415 } });
      for (const key of ['precastFlange', 'precastStud', 'studLength']) expect(pick(plain, key), key).toBeUndefined();
    });
  });

  it('the least degree of interaction', () => {
    expect(leastInteraction(250, 10, 1)).toBeCloseTo(0.4, 6);
    expect(leastInteraction(350, 20, 1)).toBeCloseTo(1 - 200000 / 203000 * 0.15, 6);
    expect(leastInteraction(350, 20, 0.5)).toBeCloseTo(0.49 * (1 - 200000 / 203000 * 0.15), 6);
  });

  it('the longitudinal shear beside the studs, by hand', () => {
    const b = beamStrength(ipe, slab), s = slabShear(b, slab, 0.15, 4, 4e-4, 500);
    expect(s.v).toBeCloseTo((plates * 250e3 / 1.1 - 0.85 * 25e3 / 1.4 * 0.15 * 0.12) / 4, 3);
    expect(s.vrd).toBeCloseTo(1e3 * (0.6 * 0.24 * 0.21 * 25 ** (2 / 3) / 1.4 + 8e-4 * 500 / 1.15), 3);
  });

  it('refuses a slender web and names what the slab steel leaves open', () => {
    const slender = { ...ipe, h: 1, tw: 0.006, a: 2 * 0.15 * 0.0107 + 0.006 * 0.9786 };
    expect(nbrCompositeRows(slender, slab, { L: 8, Lb: 1 }, [at({ mStrong: 100 })])).toMatchObject([{ status: 'unsupported', ratio: null }]);
    expect(nbrCompositeRows(ipe, { ...slab, deck: { hF: 0.09, ribs: 'parallel', perRib: 1 } }, { L: 8, Lb: 1 }, [at({ mStrong: 100 })])).toMatchObject([{ clause: 'L.2.6.1', status: 'unsupported' }]);
    const rows = nbrCompositeRows(ipe, slab, { L: 8, Lb: 1 }, [at({ mStrong: 100, vStrong: 50 }), at({ mStrong: -20 }), at({ n: -400 })]);
    expect(pick(rows, 'slabShear')).toMatchObject({ status: 'notVerified', ratio: null });
    expect(pick(rows, 'interaction')!.status).toBe('unsupported');
    expect(pick(rows, 'shear')!.capacity).toBeCloseTo(0.6 * 300 * 7.1 * 250 / 1.1 / 1e3, 1);
    expect(pick(rows, 'beamNegative')!.demand).toBe(20);
  });
});

describe('NBR 8800:2024 Annex M', () => {
  const kl = { strong: 4, weak: 4 };

  it('a compact filled tube: Npl,Rd, αc, λ0,m and χ', () => {
    const s = tube(0.2, 0.008), st = columnStrength(s, { kind: 'filled', fc: 30 }, kl), Ac = 184 ** 2, Aa = 200 ** 2 - Ac;
    expect(st.wall.class).toBe('compact');
    expect(st.NplRd).toBeCloseTo((Aa * 350 / 1.1 + Ac * 0.85 * 30 / 1.4) / 1e3, 6);
    expect(st.alphaC).toBeCloseTo(Math.min(0.9, 0.45 + 3 * Aa / 200 ** 2), 9);
    const Ne = Math.PI ** 2 * (2e5 * (200 ** 4 - 184 ** 4) / 12 + st.alphaC * st.Ec * 184 ** 4 / 12) / 4000 ** 2, l0 = Math.sqrt((Aa * 350 + Ac * 0.85 * 30) / Ne);
    expect(st.axes.weak.lambda0).toBeCloseTo(l0, 6);
    expect(st.Nrd).toBeCloseTo(chiOf(l0) * st.NplRd, 4);
  });

  it('its plastic moment, with the neutral axis found by equilibrium', () => {
    const st = sectionStrips(tube(0.2, 0.008), { kind: 'filled', fc: 30 }, 'strong'), fyd = 350 / 1.1, fc1 = 0.85 * 30 / 1.4;
    const hn = 184 ** 2 * fc1 / (2 * 184 * fc1 + 4 * 8 * 2 * fyd), Za = (200 ** 3 - 184 ** 3) / 4, Zc = 184 ** 3 / 4;
    const { M, hn: found } = plasticMoment(st, fyd, fc1);
    expect(found).toBeCloseTo(hn, 6);
    expect(M).toBeCloseTo((fyd * (Za - 16 * hn ** 2) + 0.5 * fc1 * (Zc - 184 * hn ** 2)) / 1e6, 3);
  });

  it('an encased shape bent about both axes against M.5.5.3', () => {
    const hea = { kind: 'I' as const, b: 0.2, h: 0.2, tw: 0.009, tf: 0.015, a: 2 * 0.2 * 0.015 + 0.17 * 0.009, iy: 5.5e-5, iz: 2e-5, fy: 250 };
    const spec = { kind: 'encased' as const, fc: 30, b: 0.35, h: 0.35 }, Ac = 350 ** 2 - hea.a * 1e6, fyd = 250 / 1.1, fc1 = 0.85 * 30 / 1.4;
    const x = plasticMoment(sectionStrips(hea, spec, 'strong'), fyd, fc1);
    const web = Ac * fc1 / (2 * 350 * fc1 + 2 * 9 * (2 * fyd - fc1)), flange = (Ac * fc1 + 191 * 170 * (2 * fyd - fc1)) / (2 * 350 * fc1 + 400 * (2 * fyd - fc1));
    const hx = web <= 85 ? web : flange;
    expect(x.hn).toBeCloseTo(hx, 1);
    const y = plasticMoment(sectionStrips(hea, spec, 'weak'), fyd, fc1), hy = (Ac * fc1 + 9 * (30 - 200) * (2 * fyd - fc1)) / (700 * fc1 + 60 * (2 * fyd - fc1));
    expect(y.hn).toBeCloseTo(hy, 1);
    const Za = (2 * 15 * 200 ** 2 + 170 * 81) / 4, Zan = 30 * hy ** 2 + 170 * 81 / 4, Zc = 350 ** 3 / 4 - Za, Zcn = 350 * hy ** 2 - Zan;
    expect(y.M).toBeCloseTo((fyd * (Za - Zan) + 0.5 * fc1 * (Zc - Zcn)) / 1e6, 1);
  });

  it('strength falls without jumps as the wall thins, from compact to slender', () => {
    const at350 = (t: number) => columnStrength(tube(0.4, t), { kind: 'filled', fc: 30 }, kl), classes = new Set<string>();
    let before = at350(0.009);
    for (let t = 0.0089; 0.4 / t < 5 * Math.sqrt(2e5 / 350); t -= 0.00002) {
      const now = at350(t);
      classes.add(now.wall.class);
      expect(now.Nrd).toBeLessThan(before.Nrd);
      expect(now.Nrd / before.Nrd).toBeGreaterThan(0.9);
      expect(now.axes.strong.Mrd).toBeLessThan(before.axes.strong.Mrd * 1.0005);
      before = now;
    }
    expect([...classes]).toEqual(['compact', 'semicompact', 'slender']);
  });

  it('first yield stays below the plastic moment and above the bare tube at the same stress', () => {
    const st = sectionStrips(tube(0.4, 0.007), { kind: 'filled', fc: 30 }, 'strong');
    const Me = linearMoment(st, 318, 15, 318, true);
    expect(Me).toBeLessThan(plasticMoment(st, 318, 18.2).M);
    expect(Me).toBeGreaterThan(linearMoment(st, 318, 15, 200, false));
  });

  it('round tubes take their own limits', () => {
    const chs = (t: number) => ({ kind: 'CHS' as const, b: 0.4, h: 0.4, t, a: Math.PI * (0.2 ** 2 - (0.2 - t) ** 2), iy: 1e-4, iz: 1e-4, fy: 350 });
    expect(wallClass(chs(0.005), { kind: 'filled', fc: 30 }).class).toBe('compact');
    expect(wallClass(chs(0.005), { kind: 'filled', fc: 30 }, 'strong').class).toBe('semicompact');
    expect(wallClass(chs(0.002), { kind: 'filled', fc: 30 }).class).toBe('beyond');
  });

  it('creep adds a moment only past λ0,lim', () => {
    const st = columnStrength(tube(0.2, 0.008), { kind: 'filled', fc: 30 }, { strong: 9, weak: 9 }), ax = st.axes.strong;
    expect(ax.lambda0).toBeGreaterThan(st.lambdaLim);
    expect(creepMoment('filled', ax, st.lambdaLim, 400, 10, 9)).toBeCloseTo((10 + 400 * 9 / 300) * (Math.exp(0.27 / (ax.Ne / 400 - 0.45)) - 1), 9);
    expect(creepMoment('filled', { ...ax, lambda0: st.lambdaLim }, st.lambdaLim, 400, 10, 9)).toBe(0);
  });

  it('rows: compression, the 5.5.1 equation, and a column that breaks the limits of M.1.3', () => {
    const s = tube(0.2, 0.008), rows = nbrCompositeRows(s, { kind: 'filled', fc: 30 }, { L: 4, Lb: 4 }, [at({ n: -1000, mStrong: 40, mWeak: 10 })]);
    const st = columnStrength(s, { kind: 'filled', fc: 30 }, kl), N = pick(rows, 'compression')!;
    expect(N.capacity).toBeCloseTo(st.Nrd, 2);
    expect(pick(rows, 'interaction')!.demand).toBeGreaterThanOrEqual(1000 / st.Nrd + 8 / 9 * 50 / st.axes.strong.Mrd - 1e-3);
    const thin = nbrCompositeRows({ kind: 'I', b: 0.1, h: 0.1, tw: 0.006, tf: 0.008, a: 0.0021, iy: 3.5e-6, iz: 1.3e-6, fy: 250 }, { kind: 'encased', fc: 30, b: 0.16, h: 0.6 }, { L: 3, Lb: 3 }, [at({ n: -100 })]);
    expect(pick(thin, 'cover')!.status).toBe('fail');
    expect(pick(thin, 'rebarMin')!.status).toBe('notVerified');
    expect(nbrCompositeRows(s, { kind: 'encased', fc: 30, b: 0.4, h: 0.4 }, { L: 3, Lb: 3 }, [at({ n: -100 })])).toMatchObject([{ status: 'unsupported' }]);
  });
});
