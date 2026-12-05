/**
 * The deck's reinforcement, span by span, CIRSOC 802 / AASHTO LRFD 2012:
 *
 *   slab on girders, top slab of a box   transverse bars by the equivalent strip (`strip.ts`), with
 *                                        the least reinforcement (5.7.3.3.2) and the crack control
 *                                        (5.7.3.4; class 2 exposure on top, class 1 below); bottom
 *                                        distribution bars along the bridge, 3840/√S ≤ 67 % of the
 *                                        transverse steel (9.7.3.2); shrinkage and temperature on top (5.10.8)
 *   over continuous piers                the deck's longitudinal steel the girders' negative flexure counts
 *   slab bridge                          the longitudinal steel its checks used, and bottom
 *                                        distribution 1750/√L ≤ 50 % of it (5.14.4.1)
 *   box webs and bottom slab             the webs' stirrups as checked, the bottom slab's shrinkage
 *                                        and temperature steel both ways
 */
import { LIVE_LOAD, WEARING_WEIGHT, reinforcedWeight } from '../codes';
import { girderOffsets, roadway, type BridgeSpec, type RebarSpec } from '../spec';
import { barArea, barsPerMetre, crackSpacing, flexureCapacity, flexureSteel, leastMoment, shrinkageSpacing, shrinkageSteel, lapLength } from './rc';
import { hooked, spreadCount, straight, uStirrup } from './bars';
import { stripMoments, type StripMoments } from './strip';
import type { RebarBar, RebarCheck, RebarElement } from './types';

const SIDE = 0.05;

export function deckStrip(spec: BridgeSpec): StripMoments | null {
  const d = spec.deck;
  if (d.type === 'slab') return null;
  const road = roadway(d);
  const supports = d.type === 'girders' ? girderOffsets(d) : [d.box.bottom / 2, -d.box.bottom / 2];
  return stripMoments({
    supports, left: d.width / 2, right: -d.width / 2, roadLeft: road.left, roadRight: road.right,
    slab: d.type === 'box' ? d.box.tTop : d.slab, gamma: reinforcedWeight(d.fcDeck),
    wearing: WEARING_WEIGHT * spec.loads.wearing + spec.loads.utilities, barrier: spec.loads.barrier, barrierArm: 0.2,
    code: LIVE_LOAD[spec.code],
  });
}

interface Face { mu: number; ms: number; d: number; as: number; dia: number; spacing: number; provided: number; checks: RebarCheck[] }

/** One face of a slab one metre wide: the steel `mu` needs with its least amount and its crack control, and the bars that give it. */
function slabFace(key: string, mu: number, ms: number, h: number, cover: number, fc: number, fy: number, dia: number, exposure: 1 | 2): Face {
  const d = h - cover - dia / 2000;
  const target = leastMoment(Math.abs(mu), 1, h, fc);
  const as = flexureSteel(target, 1, d, fc, fy);
  let pick = barsPerMetre(Number.isFinite(as) ? as : barArea(dia) / 0.1, Math.min(1.5 * h, 0.45), [dia, ...[12, 16, 20, 25].filter((x) => x > dia)]);
  let crack = crackSpacing(Math.abs(ms), pick.provided, 1, d, h, fc, exposure);
  for (let i = 0; i < 12 && pick.spacing > crack.smax + 1e-9 && pick.spacing > 0.1; i++) {
    pick = barsPerMetre(pick.provided * 1.1, Math.min(1.5 * h, 0.45, crack.smax), [pick.dia, ...[16, 20, 25].filter((x) => x > pick.dia)]);
    crack = crackSpacing(Math.abs(ms), pick.provided, 1, d, h, fc, exposure);
  }
  const phiMn = flexureCapacity(pick.provided, 1, d, fc, fy);
  return {
    mu, ms, d, as, dia: pick.dia, spacing: pick.spacing, provided: pick.provided,
    checks: [
      { key: `${key}Flexure`, clause: '5.7.3.2, 5.7.3.3.2', demand: target, capacity: phiMn, unit: 'kNm', ratio: target / phiMn },
      { key: `${key}Crack`, clause: '5.7.3.4', demand: pick.spacing * 1000, capacity: Math.max(0, crack.smax) * 1000, unit: 'mm', ratio: pick.spacing / Math.max(1e-9, crack.smax) },
    ],
  };
}

/** The deck of every span: a slab on girders or the top slab of a box by its strip, a slab bridge by its longitudinal steel. */
export function deckRebar(spec: BridgeSpec, r: RebarSpec): RebarElement[] {
  const d = spec.deck, fc = d.fcDeck, fy = spec.design.fy;
  const width = d.width, out: RebarElement[] = [];
  const strip = deckStrip(spec);
  const h = d.type === 'box' ? d.box.tTop : d.slab;
  const st = shrinkageSteel(width, h, fy), stS = shrinkageSpacing(h);
  const stBars = barsPerMetre(st, stS, [12, 16]);

  if (strip) {
    const bottom = slabFace('deckBottom', strip.positive.strength, strip.positive.service, h, r.coverBottom, fc, fy, r.deckBar, 1);
    const negMu = Math.abs(strip.negative.strength) > Math.abs(strip.overhang.strength) ? strip.negative : strip.overhang;
    const top = slabFace('deckTop', negMu.strength, negMu.service, h, r.coverTop, fc, fy, r.deckBar, 2);
    const se = Math.max(0.3, strip.spacing - (d.type === 'girders' ? 0.5 : d.box.tWeb)) * 1000;
    const pct = Math.min(0.67, 3840 / Math.sqrt(se) / 100);
    const distAs = pct * bottom.provided;
    const dist = barsPerMetre(Math.max(distAs, st), Math.min(1.5 * h, 0.45), [12, 16]);
    spec.spans.forEach((L, k) => {
      const checks: RebarCheck[] = [...bottom.checks, ...top.checks,
        { key: 'distribution', clause: '9.7.3.2', demand: distAs * 1e6, capacity: dist.provided * 1e6, unit: 'mm²', ratio: distAs / dist.provided },
        { key: 'shrinkage', clause: '5.10.8', demand: st * 1e6, capacity: stBars.provided * 1e6, unit: 'mm²', ratio: st / stBars.provided },
      ];
      const across = width - 2 * SIDE;
      const leg = h - r.coverTop - r.coverBottom;
      const bars: RebarBar[] = [
        { role: 'deckBottomTrans', kind: 'slabBottom', dia: bottom.dia, count: spreadCount(L - 2 * SIDE, bottom.spacing), spacing: bottom.spacing, shape: straight(across, bottom.dia, fy, fc) },
        { role: 'deckTopTrans', kind: 'slabTop', dia: top.dia, count: spreadCount(L - 2 * SIDE, top.spacing), spacing: top.spacing, shape: hooked(across, top.dia, [true, true], fy, fc, leg) },
        { role: 'deckBottomLong', kind: 'slabBottom', dia: dist.dia, count: spreadCount(across, dist.spacing), spacing: dist.spacing, shape: straight(L + lapLength(dist.dia, fy, fc), dist.dia, fy, fc) },
        { role: 'deckTopLong', kind: 'slabTop', dia: stBars.dia, count: spreadCount(across, stBars.spacing), spacing: stBars.spacing, shape: straight(L + lapLength(stBars.dia, fy, fc, true), stBars.dia, fy, fc) },
      ];
      if (d.type === 'box') bars.push(...boxWebsAndBottom(spec, r, L));
      out.push({ key: `deck:${k}`, kind: d.type === 'box' ? 'box' : 'deck', family: 'slab', where: { span: k }, section: { b: width, h }, length: L, checks, bars, notes: d.type === 'box' ? ['bridge.rebar.note.boxWebs'] : [] });
    });
    if (d.type === 'girders') {
      spec.supports.forEach((sp, k) => {
        if (sp.kind !== 'pier' || !sp.continuous || k === 0 || k === spec.supports.length - 1) return;
        const need = spec.design.deckSteelNeg * 1e-4;
        const extra = Math.max(0, need - stBars.provided);
        if (extra <= 0) return;
        const bars = barsPerMetre(extra, 0.3, [16, 20, 25, 32]);
        const reach = 0.25 * (spec.spans[k - 1]! + spec.spans[k]!) + 2 * lapLength(bars.dia, fy, fc, true);
        out.push({
          key: `deckPier:${k}`, kind: 'deckPier', family: 'slab', where: { support: k }, section: { b: width, h }, length: reach,
          checks: [{ key: 'deckNegative', clause: '5.7.3.2', demand: need * 1e6, capacity: (bars.provided + stBars.provided) * 1e6, unit: 'mm²', ratio: need / (bars.provided + stBars.provided) }],
          bars: [{ role: 'deckPierTop', kind: 'support', dia: bars.dia, count: spreadCount(width - 2 * SIDE, bars.spacing), spacing: bars.spacing, shape: straight(reach, bars.dia, fy, fc) }],
          notes: ['bridge.rebar.note.deckNegative'],
        });
      });
    }
    return out;
  }

  const mainBot = spec.design.slabSteelBottom * 1e-4, mainTop = spec.design.slabSteelTop * 1e-4;
  const bot = barsPerMetre(mainBot, Math.min(1.5 * h, 0.45), [16, 20, 25]);
  const topB = barsPerMetre(Math.max(mainTop, st), Math.min(1.5 * h, 0.45), [12, 16, 20, 25]);
  spec.spans.forEach((L, k) => {
    const pct = Math.min(0.5, 1750 / Math.sqrt(L * 1000) / 100);
    const distAs = pct * bot.provided;
    const dist = barsPerMetre(Math.max(distAs, st), Math.min(1.5 * h, 0.45), [12, 16, 20]);
    const across = width - 2 * SIDE;
    out.push({
      key: `deck:${k}`, kind: 'slabDeck', family: 'slab', where: { span: k }, section: { b: width, h }, length: L,
      checks: [
        { key: 'slabMainBottom', clause: '5.7.3.2', demand: mainBot * 1e6, capacity: bot.provided * 1e6, unit: 'mm²', ratio: mainBot / bot.provided },
        { key: 'slabMainTop', clause: '5.7.3.2', demand: Math.max(mainTop, st) * 1e6, capacity: topB.provided * 1e6, unit: 'mm²', ratio: Math.max(mainTop, st) / topB.provided },
        { key: 'distribution', clause: '5.14.4.1', demand: distAs * 1e6, capacity: dist.provided * 1e6, unit: 'mm²', ratio: distAs / dist.provided },
        { key: 'shrinkage', clause: '5.10.8', demand: st * 1e6, capacity: stBars.provided * 1e6, unit: 'mm²', ratio: st / stBars.provided },
      ],
      bars: [
        { role: 'slabBottomLong', kind: 'slabBottom', dia: bot.dia, count: spreadCount(across, bot.spacing), spacing: bot.spacing, shape: straight(L + lapLength(bot.dia, fy, fc), bot.dia, fy, fc) },
        { role: 'slabTopLong', kind: 'slabTop', dia: topB.dia, count: spreadCount(across, topB.spacing), spacing: topB.spacing, shape: straight(L + lapLength(topB.dia, fy, fc, true), topB.dia, fy, fc) },
        { role: 'slabBottomTrans', kind: 'slabBottom', dia: dist.dia, count: spreadCount(L - 2 * SIDE, dist.spacing), spacing: dist.spacing, shape: straight(across, dist.dia, fy, fc) },
        { role: 'slabTopTrans', kind: 'slabTop', dia: stBars.dia, count: spreadCount(L - 2 * SIDE, stBars.spacing), spacing: stBars.spacing, shape: hooked(across, stBars.dia, [true, true], fy, fc, h - r.coverTop - r.coverBottom) },
      ],
      notes: [],
    });
  });
  return out;
}

/** A box's webs: their stirrups as the checks used them, the legs split between the two webs; its bottom slab's shrinkage and temperature steel both ways. */
function boxWebsAndBottom(spec: BridgeSpec, r: RebarSpec, L: number): RebarBar[] {
  const b = spec.deck.box, ds = spec.design, fy = ds.fy, fc = spec.deck.fcDeck;
  const perWeb = Math.max(1, Math.ceil(ds.stirrupLegs / 4));
  const web = uStirrup(Math.max(0.05, b.tWeb - 2 * r.coverSub - ds.stirrupBar / 1000), b.h - r.coverTop - r.coverBottom, ds.stirrupBar);
  const st = shrinkageSteel(b.bottom, b.tBottom, fy), stBars = barsPerMetre(st, shrinkageSpacing(b.tBottom), [12, 16]);
  const wst = shrinkageSteel(b.h, b.tWeb, fy), webLong = barsPerMetre(wst, shrinkageSpacing(b.tWeb), [12, 16]);
  const bottomW = b.bottom - 2 * SIDE;
  return [
    { role: 'boxWebStirrup', kind: 'stirrup', dia: ds.stirrupBar, count: 2 * perWeb * spreadCount(L, ds.stirrupSpacing), spacing: ds.stirrupSpacing, shape: web },
    { role: 'boxWebLong', kind: 'continuous', dia: webLong.dia, count: 2 * 2 * spreadCount(b.h, webLong.spacing), spacing: webLong.spacing, shape: straight(L + lapLength(webLong.dia, fy, fc), webLong.dia, fy, fc) },
    { role: 'boxBottomLong', kind: 'slabBottom', dia: stBars.dia, count: 2 * spreadCount(bottomW, stBars.spacing), spacing: stBars.spacing, shape: straight(L + lapLength(stBars.dia, fy, fc), stBars.dia, fy, fc) },
    { role: 'boxBottomTrans', kind: 'slabBottom', dia: stBars.dia, count: 2 * spreadCount(L, stBars.spacing), spacing: stBars.spacing, shape: straight(bottomW, stBars.dia, fy, fc) },
  ];
}
