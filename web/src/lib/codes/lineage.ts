/**
 * Which code derives from which, and where to look when a code is silent.
 *
 * The edges are the graph in `docs/codes/README.md`, one for one: `lineage.test.ts` fails when the two
 * differ. A solid arrow there is `derives` (the child follows the parent's text, with national values); a
 * dotted one is `draws` (the child takes part of the parent, or an older edition, and the label says which);
 * a dotted arrow labelled "close" is `resembles` (similar method, no descent), which never fills a gap.
 *
 * Filling a gap (`fillChainOf`): the child's own clause always rules. Where the child is silent, the source
 * is its mother in the edition the child follows; where that mother is silent too, the mother's mother. A
 * national document the child names but that is not published, or one written for another edition of the
 * child, is not a fill: the mother is. Every filled value says where it came from.
 */

export type LineageRelation = 'derives' | 'draws' | 'resembles';

export interface LineageNode {
  /** The node's id in the documentation graph. */
  id: string;
  title: string;
  /** Stabileo applies it in some role. */
  implemented: boolean;
}

export interface LineageEdge {
  parent: string;
  child: string;
  relation: LineageRelation;
  /** The graph's label: the parent's edition the child follows, or the part it takes. */
  label?: string;
}

const node = (id: string, title: string, implemented = false): LineageNode => ({ id, title, implemented });

export const LINEAGE_NODES: readonly LineageNode[] = [
  node('NEHRP', 'NEHRP Provisions, FEMA P-2082'),
  node('ASCE7', 'ASCE 7-22, loads', true),
  node('C101', 'CIRSOC 101-2025, Argentina', true),
  node('C102', 'CIRSOC 102-2025, Argentina', true),
  node('C104', 'CIRSOC 104-2005, Argentina', true),
  node('IC103', 'INPRES-CIRSOC 103 Part I 2018, Argentina', true),
  node('SNI1726', 'SNI 1726:2019, Indonesia'),
  node('SNI1727', 'SNI 1727:2020, Indonesia'),
  node('BCP', 'BCP 2021, Pakistan'),
  node('SBC', 'SBC 301, Saudi Arabia'),
  node('NSR', 'NSR-10 Título B, Colombia'),
  node('NCH432', 'NCh 432:2025 wind, Chile'),
  node('TBDY', 'TBDY 2018, Türkiye', true),
  node('UBC', 'UBC 97, seismic'),
  node('NSCP', 'NSCP 2015, Philippines'),
  node('BNBC', 'BNBC 2020, Bangladesh'),
  node('ACI', 'ACI 318-19, concrete'),
  node('C201', 'CIRSOC 201-2025, Argentina', true),
  node('SNI2847', 'SNI 2847:2019, Indonesia'),
  node('NSRC', 'NSR-10 Título C, Colombia'),
  node('E060', 'E.060, Peru'),
  node('BCPC', 'BCP 2021 concrete, Pakistan'),
  node('AISC', 'AISC 360, steel'),
  node('C301', 'CIRSOC 301-2018, Argentina', true),
  node('EN', 'EN 1990, 1991, 1998, loads', true),
  node('UKNA', 'BS EN + UK NA', true),
  node('NAS', 'EN + national annexes'),
  node('TCVN9386', 'TCVN 9386, Vietnam'),
  node('EC2', 'EN 1992-1-1, concrete', true),
  node('BSEC2', 'BS EN 1992-1-1 + UK NA', true),
  node('NBR', 'NBR 6118, Brazil'),
  node('TS500', 'TS 500, Türkiye', true),
  node('TS498', 'TS 498:1997, Türkiye', true),
  node('SP', 'Russian SP codes'),
  node('TCVN5574', 'TCVN 5574 concrete, Vietnam'),
  node('IR2800', 'Standard 2800, 5th edition, Iran'),
  node('ECP201', 'ECP 201, Egypt'),
  node('KZ', 'SP RK 2.03-30, Kazakhstan'),
  node('TCVN2737', 'TCVN 2737 loads, Vietnam'),
];

const derives = (parent: string, child: string): LineageEdge => ({ parent, child, relation: 'derives' });
const draws = (parent: string, child: string, label?: string): LineageEdge =>
  ({ parent, child, relation: label === 'close' ? 'resembles' : 'draws', ...(label ? { label } : {}) });

export const LINEAGE_EDGES: readonly LineageEdge[] = [
  derives('NEHRP', 'ASCE7'),
  derives('ASCE7', 'C101'),
  derives('ASCE7', 'C102'),
  draws('ASCE7', 'C104', 'late 1990s'),
  draws('UBC', 'IC103', 'spectrum: Ca, Cv, Na, Nv'),
  draws('ASCE7', 'IC103', 'period; R, Cd, Ω0'),
  draws('EN', 'IC103', 'ENV 1998 damping factor'),
  draws('ASCE7', 'SNI1726', '7-16'),
  draws('ASCE7', 'SNI1727', '7-16'),
  draws('ASCE7', 'BCP', '7-16 via IBC 2021'),
  draws('ASCE7', 'SBC', '7-10 (2018 edition)'),
  draws('ASCE7', 'NSR', '7-05 wind'),
  derives('ASCE7', 'NCH432'),
  draws('NEHRP', 'TBDY', 'spectrum model'),
  draws('UBC', 'NSCP'),
  draws('ASCE7', 'BNBC', '7-05'),
  derives('ACI', 'C201'),
  draws('ACI', 'SNI2847', '318-14'),
  draws('ACI', 'NSRC'),
  draws('ACI', 'E060'),
  draws('ACI', 'BCPC', '318-19'),
  derives('AISC', 'C301'),
  derives('EN', 'UKNA'),
  derives('EN', 'NAS'),
  draws('EN', 'TCVN9386', 'EN 1998-1:2004'),
  draws('EN', 'BNBC', 'EN 1998 spectrum'),
  derives('EC2', 'BSEC2'),
  draws('EC2', 'NBR', 'close'),
  draws('EC2', 'TS500', 'close'),
  derives('SP', 'TCVN5574'),
  draws('ASCE7', 'IR2800', '7-16 form'),
  draws('EN', 'ECP201', 'EN 1998'),
  draws('EN', 'KZ', 'EN 1998, in part'),
  derives('SP', 'TCVN2737'),
];

/** The graph node each applied adapter and each code profile (`code-profiles/profiles`) belongs to. */
export const LINEAGE_OF_ADAPTER: Readonly<Record<string, string>> = {
  'asce7-22-basis': 'ASCE7', 'asce7-22-loads': 'ASCE7', 'asce7-22-wind': 'ASCE7', 'asce7-22-snow': 'ASCE7', 'asce7-22-seismic': 'ASCE7',
  'cirsoc101-2025-basis': 'C101', 'cirsoc101-2025-loads': 'C101', 'cirsoc101-2025-thermal': 'C101',
  'cirsoc102-2025': 'C102', 'cirsoc104-2005': 'C104', 'inpres103-2018': 'IC103',
  'en1990': 'EN', 'en1991-1-1': 'EN', 'en1991-1-3': 'EN', 'en1991-1-4': 'EN', 'en1998-1': 'EN',
  'en1990-uk': 'UKNA', 'en1991-1-1-uk': 'UKNA', 'en1991-1-3-uk': 'UKNA', 'en1991-1-4-uk': 'UKNA',
  'ts500-2000-basis': 'TS500', 'ts498-1997-loads': 'TS498', 'ts498-1997-wind': 'TS498', 'ts498-1997-snow': 'TS498', 'tbdy2018': 'TBDY',
  'cirsoc301-2018': 'C301',
  'asce7-22': 'ASCE7', 'cirsoc-101-2025': 'C101', 'en-1990-1991': 'EN', 'en-1990-1991-uk': 'UKNA', 'ts498-1997': 'TS498',
  'en-1992-1-1': 'EC2', 'bs-en-1992-1-1': 'BSEC2',
};

export function lineageNode(id: string): LineageNode | undefined {
  return LINEAGE_NODES.find((n) => n.id === id);
}

/**
 * Where to look, in order, for what code `id` is silent on: its mothers by `derives` first, then by
 * `draws` (each limited to the part its label names), then theirs. `resembles` is never followed.
 */
export function fillChainOf(id: string): LineageEdge[] {
  const out: LineageEdge[] = [];
  const seen = new Set<string>([id]);
  let frontier = [id];
  while (frontier.length) {
    const next: string[] = [];
    for (const child of frontier) {
      const up = LINEAGE_EDGES.filter((e) => e.child === child && e.relation !== 'resembles')
        .sort((a, b) => (a.relation === b.relation ? 0 : a.relation === 'derives' ? -1 : 1));
      for (const e of up) {
        if (seen.has(e.parent)) continue;
        seen.add(e.parent);
        out.push(e);
        next.push(e.parent);
      }
    }
    frontier = next;
  }
  return out;
}
