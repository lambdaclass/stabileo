/**
 * The deck's reinforcement, span by span, by the code's rules (`rules.ts`):
 *
 *   slab on girders, top slab of a box   transverse bars by the strip across (`strip.ts`), with the
 *                                        least steel and the crack control (AASHTO: class 2
 *                                        exposure on top, class 1 below, Service I; Eurocode: wk
 *                                        0.3 mm quasi-permanent); bottom distribution bars along
 *                                        the bridge (AASHTO 9.7.3.2: 3840/√S ≤ 67 %; EN 1992-1-1
 *                                        9.3.1.1(2): 20 % and As,min); the top's least steel along
 *                                        it (AASHTO 5.10.8; EN 1992-1-1 7.3.2 and 20 % of the top's)
 *   over continuous piers                the deck's longitudinal steel the girders' negative flexure counts
 *   slab bridge                          the longitudinal steel its checks used, and bottom
 *                                        distribution (AASHTO 5.14.4.1: 1750/√L ≤ 50 %; EN 1992-1-1
 *                                        9.3.1.1(2))
 *   box webs and bottom slab             the webs' stirrups as checked, the bottom slab's and the
 *                                        webs' least steel both ways
 */
import { LIVE_LOAD, concreteOf } from '../codes';
import { girderOffsets, roadway, type BridgeSpec, type RebarSpec } from '../spec';
import { barArea, barsPerMetre } from './rc';
import { barsOf, spreadCount, type Bars } from './bars';
import { rcRules, type RcRules } from './rules';
import { stripMoments, type StripMoment, type StripMoments } from './strip';
import type { RebarBar, RebarCheck, RebarElement } from './types';

const SIDE = 0.05;

export function deckStrip(spec: BridgeSpec): StripMoments | null {
  const d = spec.deck, l = spec.loads, cr = concreteOf(spec.code), ec = spec.code === 'eurocode';
  if (d.type === 'slab') return null;
  const road = roadway(d);
  const bands: Array<[number, number]> = [];
  if (d.sidewalkLeft > 0) bands.push([road.left, road.left + d.sidewalkLeft]);
  if (d.sidewalkRight > 0) bands.push([road.right - d.sidewalkRight, road.right]);
  const walk = (ec || l.pedestrian > 0) && bands.length ? { bands, withTraffic: ec ? 3 : l.pedestrian, alone: ec ? 5 : l.pedestrian } : undefined;
  const supports = d.type === 'girders' ? girderOffsets(d) : [d.box.bottom / 2, -d.box.bottom / 2];
  return stripMoments({
    supports, left: d.width / 2, right: -d.width / 2, roadLeft: road.left, roadRight: road.right,
    slab: d.type === 'box' ? d.box.tTop : d.slab, gamma: cr.weight(d.fcDeck),
    wearing: cr.wearing * l.wearing + l.utilities, barrier: l.barrier, barrierArm: 0.2,
    code: LIVE_LOAD[spec.code],
    ...(walk ? { walks: walk } : {}),
    ...(ec ? { lm1: { surfacing: l.wearing } } : {}),
  });
}

interface Face { d: number; dia: number; spacing: number; provided: number; checks: RebarCheck[] }

/** One face of a slab one metre wide: the steel `m` needs with its least amount and its crack control, and the bars that give it. */
function slabFace(R: RcRules, key: string, m: StripMoment, h: number, cover: number, fc: number, fy: number, dia: number, exposure: 1 | 2): Face {
  const d = h - cover - dia / 2000;
  const f = R.flexure(m.strength, 1, h, d, fc, fy, dia);
  const sMax = R.slabSpacing(h).main;
  const sizes = (from: number) => [from, ...[12, 16, 20, 25].filter((x) => x > from)];
  let pick = barsPerMetre(Number.isFinite(f.as) ? f.as : barArea(dia) / 0.1, sMax, sizes(dia));
  const service = { char: m.service, qp: m.qp };
  let crack = R.crack(service, pick.provided, 1, d, h, fc, fy, exposure);
  for (let i = 0; i < 12 && pick.spacing > crack.smax + 1e-9 && pick.spacing > 0.1; i++) {
    pick = barsPerMetre(pick.provided * 1.1, Math.min(sMax, crack.smax), sizes(pick.dia));
    crack = R.crack(service, pick.provided, 1, d, h, fc, fy, exposure);
  }
  const mr = R.capacity(pick.provided, 1, d, fc, fy);
  return {
    d, dia: pick.dia, spacing: pick.spacing, provided: pick.provided,
    checks: [
      { key: `${key}Flexure`, clause: R.cite('flexure'), demand: f.target, capacity: mr, unit: 'kNm', ratio: Number.isFinite(f.as) ? Math.max(f.target / mr, f.as / pick.provided) : Infinity },
      { key: `${key}Crack`, clause: R.cite('crack'), demand: pick.spacing * 1000, capacity: Math.max(0, crack.smax) * 1000, unit: 'mm', ratio: crack.stress > 0 ? pick.spacing / Math.max(1e-9, crack.smax) : 0 },
    ],
  };
}

/** The deck of every span: a slab on girders or the top slab of a box by its strip, a slab bridge by its longitudinal steel. */
export function deckRebar(spec: BridgeSpec, r: RebarSpec): RebarElement[] {
  const d = spec.deck, fc = d.fcDeck, fy = spec.design.fy, R = rcRules(spec.code), B = barsOf(R, fy, fc);
  const width = d.width, out: RebarElement[] = [];
  const strip = deckStrip(spec);
  const h = d.type === 'box' ? d.box.tTop : d.slab;
  const across = width - 2 * SIDE, leg = h - r.coverTop - r.coverBottom;

  if (strip) {
    const bottom = slabFace(R, 'deckBottom', strip.positive, h, r.coverBottom, fc, fy, r.deckBar, 1);
    const negMu = Math.abs(strip.negative.strength) > Math.abs(strip.overhang.strength) ? strip.negative : strip.overhang;
    const top = slabFace(R, 'deckTop', negMu, h, r.coverTop, fc, fy, r.deckBar, 2);
    const se = Math.max(0.3, strip.spacing - (d.type === 'girders' ? 0.5 : d.box.tWeb));
    const sec = R.slabSpacing(h).secondary;
    const distAs = R.distribution(bottom.provided, se, 1, h, bottom.d, fc, fy);
    const topAs = Math.max(R.surface(width, h, fc, fy, 12), R.code === 'eurocode' ? R.distribution(top.provided, se, 1, h, top.d, fc, fy) : 0);
    const dist = barsPerMetre(Math.max(distAs, R.code === 'eurocode' ? 0 : topAs), sec, [12, 16]);
    const topLong = barsPerMetre(topAs, R.code === 'eurocode' ? Math.min(sec, R.surfaceSpacing(h)) : R.surfaceSpacing(h), [12, 16]);
    spec.spans.forEach((L, k) => {
      const checks: RebarCheck[] = [...bottom.checks, ...top.checks,
        { key: 'distribution', clause: R.cite('distribution'), demand: distAs * 1e6, capacity: dist.provided * 1e6, unit: 'mm²', ratio: distAs / dist.provided },
        { key: 'shrinkage', clause: R.cite(R.code === 'eurocode' ? 'distribution' : 'shrinkage'), demand: topAs * 1e6, capacity: topLong.provided * 1e6, unit: 'mm²', ratio: topAs / topLong.provided },
      ];
      const bars: RebarBar[] = [
        { role: 'deckBottomTrans', kind: 'slabBottom', dia: bottom.dia, count: spreadCount(L - 2 * SIDE, bottom.spacing), spacing: bottom.spacing, shape: B.straight(across, bottom.dia) },
        { role: 'deckTopTrans', kind: 'slabTop', dia: top.dia, count: spreadCount(L - 2 * SIDE, top.spacing), spacing: top.spacing, shape: B.hooked(across, top.dia, [true, true], leg) },
        { role: 'deckBottomLong', kind: 'slabBottom', dia: dist.dia, count: spreadCount(across, dist.spacing), spacing: dist.spacing, shape: B.straight(L + R.lap(dist.dia, fy, fc), dist.dia) },
        { role: 'deckTopLong', kind: 'slabTop', dia: topLong.dia, count: spreadCount(across, topLong.spacing), spacing: topLong.spacing, shape: B.straight(L + R.lap(topLong.dia, fy, fc, true), topLong.dia, true) },
      ];
      if (d.type === 'box') bars.push(...boxWebsAndBottom(spec, r, L, R, B));
      out.push({ key: `deck:${k}`, kind: d.type === 'box' ? 'box' : 'deck', family: 'slab', where: { span: k }, section: { b: width, h }, length: L, checks, bars, notes: [...(d.type === 'box' ? ['bridge.rebar.note.boxWebs'] : []), ...(R.code === 'eurocode' ? ['bridge.rebar.note.stripEC'] : [])] });
    });
    if (d.type === 'girders') {
      spec.supports.forEach((sp, k) => {
        if (sp.kind !== 'pier' || !sp.continuous || k === 0 || k === spec.supports.length - 1) return;
        const need = spec.design.deckSteelNeg * 1e-4;
        const extra = Math.max(0, need - topLong.provided);
        if (extra <= 0) return;
        const bars = barsPerMetre(extra, 0.3, [16, 20, 25, 32]);
        const reach = 0.25 * (spec.spans[k - 1]! + spec.spans[k]!) + 2 * R.lap(bars.dia, fy, fc, true);
        out.push({
          key: `deckPier:${k}`, kind: 'deckPier', family: 'slab', where: { support: k }, section: { b: width, h }, length: reach,
          checks: [{ key: 'deckNegative', clause: R.cite('deckNegative'), demand: need * 1e6, capacity: (bars.provided + topLong.provided) * 1e6, unit: 'mm²', ratio: need / (bars.provided + topLong.provided) }],
          bars: [{ role: 'deckPierTop', kind: 'support', dia: bars.dia, count: spreadCount(width - 2 * SIDE, bars.spacing), spacing: bars.spacing, shape: B.straight(reach, bars.dia, true) }],
          notes: ['bridge.rebar.note.deckNegative'],
        });
      });
    }
    return out;
  }

  const st = R.surface(width, h, fc, fy, 12), sec = R.slabSpacing(h);
  const mainBot = spec.design.slabSteelBottom * 1e-4, mainTop = spec.design.slabSteelTop * 1e-4;
  const bot = barsPerMetre(mainBot, sec.main, [16, 20, 25, 32]);
  const topB = barsPerMetre(Math.max(mainTop, st), sec.main, [12, 16, 20, 25, 32]);
  const topTrans = barsPerMetre(Math.max(st, R.code === 'eurocode' ? 0.2 * topB.provided : 0), R.code === 'eurocode' ? Math.min(sec.secondary, R.surfaceSpacing(h)) : R.surfaceSpacing(h), [12, 16]);
  spec.spans.forEach((L, k) => {
    const distAs = R.code === 'eurocode' ? R.distribution(bot.provided, L, 1, h, h - r.coverBottom - 0.01, fc, fy) : Math.min(0.5, 1750 / Math.sqrt(L * 1000) / 100) * bot.provided;
    const dist = barsPerMetre(Math.max(distAs, st), sec.secondary, [12, 16, 20]);
    out.push({
      key: `deck:${k}`, kind: 'slabDeck', family: 'slab', where: { span: k }, section: { b: width, h }, length: L,
      checks: [
        { key: 'slabMainBottom', clause: R.cite('flexure'), demand: mainBot * 1e6, capacity: bot.provided * 1e6, unit: 'mm²', ratio: mainBot / bot.provided },
        { key: 'slabMainTop', clause: R.cite('flexure'), demand: Math.max(mainTop, st) * 1e6, capacity: topB.provided * 1e6, unit: 'mm²', ratio: Math.max(mainTop, st) / topB.provided },
        { key: 'distribution', clause: R.cite('slabDistribution'), demand: distAs * 1e6, capacity: dist.provided * 1e6, unit: 'mm²', ratio: distAs / dist.provided },
        { key: 'shrinkage', clause: R.cite('shrinkage'), demand: st * 1e6, capacity: topTrans.provided * 1e6, unit: 'mm²', ratio: st / topTrans.provided },
      ],
      bars: [
        { role: 'slabBottomLong', kind: 'slabBottom', dia: bot.dia, count: spreadCount(across, bot.spacing), spacing: bot.spacing, shape: B.straight(L + R.lap(bot.dia, fy, fc), bot.dia) },
        { role: 'slabTopLong', kind: 'slabTop', dia: topB.dia, count: spreadCount(across, topB.spacing), spacing: topB.spacing, shape: B.straight(L + R.lap(topB.dia, fy, fc, true), topB.dia, true) },
        { role: 'slabBottomTrans', kind: 'slabBottom', dia: dist.dia, count: spreadCount(L - 2 * SIDE, dist.spacing), spacing: dist.spacing, shape: B.straight(across, dist.dia) },
        { role: 'slabTopTrans', kind: 'slabTop', dia: topTrans.dia, count: spreadCount(L - 2 * SIDE, topTrans.spacing), spacing: topTrans.spacing, shape: B.hooked(across, topTrans.dia, [true, true], leg) },
      ],
      notes: [],
    });
  });
  return out;
}

/** A box's webs: their stirrups as the checks used them, the legs split between the two webs; its bottom slab's and webs' least steel both ways. */
function boxWebsAndBottom(spec: BridgeSpec, r: RebarSpec, L: number, R: RcRules, B: Bars): RebarBar[] {
  const b = spec.deck.box, ds = spec.design, fy = ds.fy, fc = spec.deck.fcDeck;
  const perWeb = Math.max(1, Math.ceil(ds.stirrupLegs / 4));
  const web = B.uStirrup(Math.max(0.05, b.tWeb - 2 * r.coverSub - ds.stirrupBar / 1000), b.h - r.coverTop - r.coverBottom, ds.stirrupBar);
  const st = R.surface(b.bottom, b.tBottom, fc, fy, 12), stBars = barsPerMetre(st, R.surfaceSpacing(b.tBottom), [12, 16]);
  const wst = R.surface(b.h, b.tWeb, fc, fy, 12), webLong = barsPerMetre(wst, R.surfaceSpacing(b.tWeb), [12, 16]);
  const bottomW = b.bottom - 2 * SIDE;
  return [
    { role: 'boxWebStirrup', kind: 'stirrup', dia: ds.stirrupBar, count: 2 * perWeb * spreadCount(L, ds.stirrupSpacing), spacing: ds.stirrupSpacing, shape: web },
    { role: 'boxWebLong', kind: 'continuous', dia: webLong.dia, count: 2 * 2 * spreadCount(b.h, webLong.spacing), spacing: webLong.spacing, shape: B.straight(L + R.lap(webLong.dia, fy, fc), webLong.dia) },
    { role: 'boxBottomLong', kind: 'slabBottom', dia: stBars.dia, count: 2 * spreadCount(bottomW, stBars.spacing), spacing: stBars.spacing, shape: B.straight(L + R.lap(stBars.dia, fy, fc), stBars.dia) },
    { role: 'boxBottomTrans', kind: 'slabBottom', dia: stBars.dia, count: 2 * spreadCount(L, stBars.spacing), spacing: stBars.spacing, shape: B.straight(bottomW, stBars.dia) },
  ];
}
