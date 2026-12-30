/**
 * Which code derives from which, and where to look when a code is silent.
 *
 * The edges are the lineage graph of the building-codes research docs, one for one: its formal/docs.py
 * fails when the two differ. A solid arrow there is `derives` (the child follows the
 * parent's text, with national values); a dotted one is `draws` (the child takes part of the parent, or an older edition, and the label says which);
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
  node('SNI1726', 'SNI 1726:2019, Indonesia', true),
  node('SNI1727', 'SNI 1727:2020, Indonesia', true),
  node('BCP', 'BCP 2021, Pakistan', true),
  node('SBC', 'SBC 301, Saudi Arabia'),
  node('NSR', 'NSR-10 Títulos A y B, Colombia', true),
  node('NCH432', 'NCh 432:2025 wind, Chile', true),
  node('NCH433', 'NCh 3171, 1537, 431 and 433, Chile', true),
  node('NCH2369', 'NCh 2369:2025 industrial seismic, Chile', true),
  node('NBBO', 'APNB 1225002, 1225003 and NBDS, Bolivia', true),
  node('TBDY', 'TBDY 2018, Türkiye', true),
  node('UBC', 'UBC 97, seismic'),
  node('NSCP', 'NSCP 2015, Philippines'),
  node('BNBC', 'BNBC 2020, Bangladesh', true),
  node('ACI', 'ACI 318-19, concrete'),
  node('C201', 'CIRSOC 201-2025, Argentina', true),
  node('SNI2847', 'SNI 2847:2019, Indonesia', true),
  node('NSRC', 'NSR-10 Título C, Colombia', true),
  node('DS60', 'DS 60 concrete, Chile', true),
  node('E060', 'E.060, Peru', true),
  node('E030', 'E.020 and E.030, Peru', true),
  node('BCPC', 'BCP 2021 concrete, Pakistan'),
  node('AISC', 'AISC 360, steel'),
  node('C301', 'CIRSOC 301-2018, Argentina', true),
  node('NSRF', 'NSR-10 Título F, Colombia', true),
  node('E090', 'E.090 steel, Peru', true),
  node('NCH427', 'NCh 427/1:2016 steel, Chile', true),
  node('EN', 'EN 1990, 1991, 1998, loads', true),
  node('UKNA', 'BS EN + UK NA', true),
  node('NAS', 'EN + national annexes'),
  node('TCVN9386', 'TCVN 9386, Vietnam', true),
  node('EC2', 'EN 1992-1-1, concrete', true),
  node('BSEC2', 'BS EN 1992-1-1 + UK NA', true),
  node('NBR', 'NBR 6118, 6120, 6123, 8681 and 15421, Brazil', true),
  node('TS500', 'TS 500, Türkiye', true),
  node('TS498', 'TS 498:1997, Türkiye', true),
  node('CYTHYE', 'ÇYTHYE 2018, Türkiye', true),
  node('SNI1729', 'SNI 1729:2020, Indonesia', true),
  node('SP', 'Russian SP codes'),
  node('TCVN5574', 'TCVN 5574 concrete, Vietnam', true),
  node('IR2800', 'Standard 2800, 5th edition, Iran'),
  node('ECP201', 'ECP 201, Egypt'),
  node('KZ', 'SP RK 2.03-30, Kazakhstan'),
  node('TCVN2737', 'TCVN 2737 loads, Vietnam', true),
  node('NEC', 'NEC-15, Ecuador', true),
  node('NSE', 'AGIES NSE 2024, Guatemala'),
  node('REP', 'REP-2021, Panamá'),
  node('CSCR', 'CSCR-2010, Costa Rica'),
  node('NTC', 'NTC CDMX 2023, Mexico', true),
  node('RNC', 'RNC-07, Nicaragua'),
  node('PRBC', 'PRBC 2018, Puerto Rico'),
  node('CHOC', 'CHOC-08, Honduras'),
  node('CDCRD', 'CDCRD 2026, Dominican Republic'),
  node('SI413', 'SI 412, SI 413:2023, Israel'),
  node('RPA', 'RPA 2024, Algeria'),
  node('KSEN', 'KS EN + Kenyan NA, Kenya'),
  node('ESEN', 'ES EN 1990–1998:2015, Ethiopia'),
  node('SANS', 'SANS 10160, South Africa'),
  node('RPS', 'RPS 2000/2011, Morocco'),
  node('DBC', 'DBC 2021, Dubai'),
  node('OSC', 'OSC 2013, Oman'),
  node('ISC', 'Seismic Code 2014, Iraq'),
  node('SGNA', 'SS EN + Singapore NA'),
  node('THMR', 'MR 2566, Thailand'),
  node('TWRC', 'Concrete design spec 2017, Taiwan'),
  node('MNBC', 'MNBC 2020/2025 Part 3, Myanmar'),
  node('NBC105', 'NBC 105:2025, Nepal'),
  node('IS', 'IS 875, IS 1893, India', true),
  node('NBC103', 'NBC 103, NBC 104, Nepal'),
  node('NTCIT', 'NTC 2018, Italy', true),
  node('CTE', 'CTE DB SE, SE-AE, Spain'),
  node('CE', 'Código Estructural, Spain', true),
  node('SIA', 'SIA 260–267, Switzerland'),
  node('NPR9998', 'NPR 9998, Netherlands'),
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
  draws('ASCE7', 'NCH432', '7-22 procedures, 50-year gust'),
  draws('ASCE7', 'NCH433', '7-05 live loads and snow'),
  draws('NCH433', 'NCH2369', 'seismic zones and force distribution'),
  draws('ASCE7', 'NBBO', 'combinations, wind and static method'),
  draws('NEHRP', 'TBDY', 'spectrum model'),
  draws('UBC', 'NSCP'),
  draws('ASCE7', 'BNBC', '7-05'),
  draws('ACI', 'BNBC', '318-08'),
  draws('AISC', 'BNBC', '360-05'),
  draws('AISC', 'NEC', '360-10'),
  draws('AISC', 'CYTHYE', '360-16'),
  draws('AISC', 'SNI1729', '360-16'),
  derives('ACI', 'C201'),
  draws('ACI', 'SNI2847', '318-14'),
  draws('ACI', 'NSRC'),
  draws('ACI', 'DS60', '318-08'),
  draws('ACI', 'E060'),
  draws('ACI', 'NTC', '318-19'),
  draws('AISC', 'NTC', '360-16'),
  draws('ACI', 'BCPC', '318-19'),
  derives('AISC', 'C301'),
  draws('AISC', 'NSRF', '360-10'),
  draws('AISC', 'E090', 'LRFD 1999'),
  draws('AISC', 'NCH427', '360-10'),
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
  draws('EN', 'TCVN2737', 'EN 1991-1-4 pressure zones'),
  draws('ASCE7', 'TCVN2737', 'k(z) and gust factor'),
  draws('ASCE7', 'NEC', '7-10'),
  draws('ASCE7', 'NSE', '7-22'),
  draws('ACI', 'NSE', '318S-19'),
  draws('ASCE7', 'REP', '7-05'),
  draws('ACI', 'REP', '318-19'),
  draws('ACI', 'CSCR', '318-08'),
  draws('NTC', 'CSCR', 'close'),
  draws('NTC', 'RNC', 'close'),
  draws('ASCE7', 'PRBC', '7-16 via IBC 2018'),
  draws('ASCE7', 'CDCRD', '7-22'),
  draws('UBC', 'CHOC', 'UBC 94'),
  draws('EN', 'SI413', 'EN 1990, 1998'),
  draws('EN', 'RPA', 'EN 1998'),
  derives('EN', 'KSEN'),
  derives('EC2', 'KSEN'),
  derives('EN', 'ESEN'),
  draws('EN', 'SANS', 'EN 1990, 1998 adapted'),
  draws('UBC', 'RPS', 'close'),
  draws('ASCE7', 'DBC', '7-16'),
  draws('ACI', 'DBC', '318-19'),
  draws('EN', 'OSC', 'q, DCL/DCN'),
  draws('ASCE7', 'OSC', '7-16 spectrum shape'),
  draws('ASCE7', 'ISC', '7-10 via IBC 2012'),
  derives('UKNA', 'SGNA'),
  draws('ACI', 'THMR', '318-99 factors and φ'),
  draws('ACI', 'TWRC', '318-05'),
  draws('ASCE7', 'MNBC', '7-05'),
  draws('ACI', 'MNBC', '318-08'),
  draws('EN', 'NBC105', 'EN 1998 spectrum'),
  draws('IS', 'NBC105', 'seismic weight'),
  derives('IS', 'NBC103'),
  draws('EN', 'NTCIT', 'EN procedures, own hazard grid'),
  draws('EN', 'CTE', 'close'),
  derives('EC2', 'CE'),
  draws('EC2', 'NTCIT', 'what it leaves to EN'),
  draws('EN', 'SIA', 'close'),
  draws('EN', 'NPR9998', 'EN 1998, in part'),
];

/** The graph node each applied adapter and each code profile (`code-profiles/profiles`) belongs to. */
export const LINEAGE_OF_ADAPTER: Readonly<Record<string, string>> = {
  'asce7-22-basis': 'ASCE7', 'asce7-22-loads': 'ASCE7', 'asce7-22-wind': 'ASCE7', 'asce7-22-snow': 'ASCE7', 'asce7-22-seismic': 'ASCE7',
  'cirsoc101-2025-basis': 'C101', 'cirsoc101-2025-loads': 'C101', 'cirsoc101-2025-thermal': 'C101',
  'cirsoc102-2025': 'C102', 'cirsoc104-2005': 'C104', 'inpres103-2018': 'IC103',
  'en1990': 'EN', 'en1991-1-1': 'EN', 'en1991-1-3': 'EN', 'en1991-1-4': 'EN', 'en1998-1': 'EN',
  'en1990-uk': 'UKNA', 'en1991-1-1-uk': 'UKNA', 'en1991-1-3-uk': 'UKNA', 'en1991-1-4-uk': 'UKNA',
  'ts500-2000-basis': 'TS500', 'ts498-1997-loads': 'TS498', 'ts498-1997-wind': 'TS498', 'ts498-1997-snow': 'TS498', 'tbdy2018': 'TBDY', 'cythye-2018': 'CYTHYE',
  'nec15-basis': 'NEC', 'nec15-loads': 'NEC', 'nec15-wind': 'NEC', 'nec15-hail': 'NEC', 'nec15-seismic': 'NEC', 'nec15-steel': 'NEC',
  'ntc23-basis': 'NTC', 'ntc23-loads': 'NTC', 'ntc23-wind': 'NTC', 'ntc23-hail': 'NTC', 'ntc23-seismic': 'NTC',
  'is456-basis': 'IS', 'is875-loads': 'IS', 'is875-3-wind': 'IS', 'is1893-seismic': 'IS',
  'nsr10-basis': 'NSR', 'nsr10-loads': 'NSR', 'nsr10-wind': 'NSR', 'nsr10-hail': 'NSR', 'nsr10-seismic': 'NSR',
  'e060-basis': 'E030', 'e020-loads': 'E030', 'e020-wind': 'E030', 'e020-snow': 'E030', 'e030-seismic': 'E030',
  'bnbc2020-basis': 'BNBC', 'bnbc2020-loads': 'BNBC', 'bnbc2020-wind': 'BNBC', 'bnbc2020-seismic': 'BNBC', 'bnbc2020-concrete': 'BNBC', 'bnbc2020-steel': 'BNBC',
  'nch3171-basis': 'NCH433', 'nch1537-loads': 'NCH433', 'nch431-snow': 'NCH433', 'nch433-seismic': 'NCH433', 'nch2369-seismic': 'NCH2369', 'nch432-wind': 'NCH432', 'nch-1537': 'NCH433',
  'nb1225002-basis': 'NBBO', 'nb1225002-loads': 'NBBO', 'nb1225003-wind': 'NBBO', 'nbds2023-seismic': 'NBBO', 'nb-1225002': 'NBBO',
  'tcvn5574-2018': 'TCVN5574', 'tcvn2737-basis': 'TCVN2737', 'tcvn2737-loads': 'TCVN2737', 'tcvn2737-wind': 'TCVN2737', 'tcvn-2737': 'TCVN2737', 'tcvn9386-seismic': 'TCVN9386',
  'bcp2021-basis': 'BCP', 'bcp2021-loads': 'BCP', 'bcp2021-wind': 'BCP', 'bcp2021-seismic': 'BCP',
  'sni1726-basis': 'SNI1726', 'sni1726-seismic': 'SNI1726', 'sni1727-loads': 'SNI1727', 'sni1727-wind': 'SNI1727', 'sni-1727': 'SNI1727', 'sni2847-2019': 'SNI2847', 'sni1729-2020': 'SNI1729',
  'nbr8681-basis': 'NBR', 'nbr6120-loads': 'NBR', 'nbr6123-wind': 'NBR', 'nbr15421-seismic': 'NBR',
  'nsr10-c-2010': 'NSRC', 'ds60-2011': 'DS60', 'e060-2009': 'E060', 'ntc-concreto-2023': 'NTC',
  'cirsoc301-2018': 'C301', 'nsr10-f2': 'NSRF', 'is800-2007': 'IS', 'nbr8800-2024': 'NBR', 'nbr8800-2008': 'NBR', 'e090-2006': 'E090', 'nch427-2016': 'NCH427', 'ntc-acero-2023': 'NTC',
  'asce7-22': 'ASCE7', 'cirsoc-101-2025': 'C101', 'en-1990-1991': 'EN', 'en-1990-1991-uk': 'UKNA', 'ts498-1997': 'TS498', 'nec-15': 'NEC', 'nbr-6120': 'NBR', 'ntc-2023': 'NTC', 'is-875-2': 'IS', 'nsr-10': 'NSR', 'e-020': 'E030', 'bnbc-2020': 'BNBC', 'bcp-2021': 'BCP',
  'en-1992-1-1': 'EC2', 'bs-en-1992-1-1': 'BSEC2', 'ce-anejo-19': 'CE', 'ce2021-concrete': 'CE', 'ce2021-steel': 'CE', 'ntc-2018-concrete': 'NTCIT', 'ntc2018-concrete': 'NTCIT', 'ntc2018-steel': 'NTCIT',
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
