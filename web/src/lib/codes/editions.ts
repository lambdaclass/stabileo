import { REGULATIONS } from './regulation';

/**
 * Every code Stabileo offers, edition by edition: the Argentine ones from `REGULATIONS`, the rest here. A
 * `superseded` edition was replaced by `supersededBy`; a `current` one is still the reference edition, even where
 * `newer` names a later one its body has published and jurisdictions have not taken up yet. Legal adoption is
 * `inForce`. `amendments` lists only those a source in the repository records, not necessarily all.
 */
export type EditionStatus = 'current' | 'superseded' | 'withdrawn';

export interface Amendment {
  kind: 'amendment' | 'corrigendum' | 'erratum' | 'supplement';
  id: string;
}

export interface CodeEdition {
  code: string;
  name: string;
  edition: string;
  status: EditionStatus;
  supersededBy?: string;
  newer?: string;
  amendments: readonly Amendment[];
  inForce: { instrument: string; effectiveFrom?: string; published: string } | null;
}

const ARGENTINE_STATUS: Record<string, Pick<CodeEdition, 'status' | 'supersededBy'>> = {
  'cirsoc-101 2005': { status: 'superseded', supersededBy: '2025' },
  'cirsoc-102 2005': { status: 'superseded', supersededBy: '2025' },
  'cirsoc-201 2005': { status: 'superseded', supersededBy: '2025' },
  'inpres-cirsoc-103-ii 2005': { status: 'superseded', supersededBy: '2021' },
};

const foreign = (code: string, name: string, edition: string, amendments: Amendment[] = [], status: Pick<CodeEdition, 'status' | 'supersededBy' | 'newer'> = { status: 'current' }): CodeEdition =>
  ({ code, name, edition, ...status, amendments, inForce: null });

export const CODE_EDITIONS: readonly CodeEdition[] = [
  ...REGULATIONS.map((r): CodeEdition => ({
    code: r.id, name: r.name, edition: r.edition, ...(ARGENTINE_STATUS[`${r.id} ${r.edition}`] ?? { status: 'current' }),
    amendments: [], inForce: r.inForce,
  })),
  foreign('en-1990', 'EN 1990', '2002', [{ kind: 'amendment', id: 'A1:2005' }], { status: 'current', newer: '2023' }),
  foreign('en-1991-1-1', 'EN 1991-1-1', '2002'),
  foreign('en-1991-1-3', 'EN 1991-1-3', '2003'),
  foreign('en-1991-1-4', 'EN 1991-1-4', '2005'),
  foreign('en-1998-1', 'EN 1998-1', '2004', [], { status: 'current', newer: 'EN 1998-1-1:2024' }),
  foreign('en-1992-1-1', 'EN 1992-1-1', '2004', [{ kind: 'corrigendum', id: 'AC:2008' }, { kind: 'corrigendum', id: 'AC:2010' }], { status: 'current', newer: '2023' }),
  foreign('en-1993-1-1', 'EN 1993-1-1', '2005', [], { status: 'current', newer: '2022' }),
  foreign('bs-en-1990', 'BS EN 1990 + UK NA', 'NA 2004', [{ kind: 'amendment', id: 'NA A1:2009' }]),
  foreign('bs-en-1991-1-1', 'BS EN 1991-1-1 + UK NA', 'NA 2005'),
  foreign('bs-en-1991-1-3', 'BS EN 1991-1-3 + UK NA', 'NA 2005'),
  foreign('bs-en-1991-1-4', 'BS EN 1991-1-4 + UK NA', 'NA 2005'),
  foreign('bs-en-1992-1-1', 'BS EN 1992-1-1 + UK NA', 'NA 2005', [{ kind: 'amendment', id: 'NA A1:2009' }]),
  foreign('asce-7', 'ASCE/SEI 7', '2022'),
  foreign('aci-318', 'ACI 318', '2019', [], { status: 'current', newer: '2025' }),
  foreign('aisc-360', 'ANSI/AISC 360', '2022'),
  foreign('ts-498', 'TS 498', '1997', [], { status: 'superseded', supersededBy: '2021' }),
  foreign('ts-500', 'TS 500', '2000'),
  foreign('tbdy', 'TBDY', '2018'),
  foreign('cythye', 'ÇYTHYE', '2018'),
  foreign('nec-se-cg', 'NEC-SE-CG', '2015'),
  foreign('nec-se-ds', 'NEC-SE-DS', '2015'),
  foreign('nec-se-ac', 'NEC-SE-AC', '2015'),
  foreign('nbr-8681', 'ABNT NBR 8681', '2003', [], { status: 'superseded', supersededBy: '2025' }),
  foreign('nbr-6120', 'ABNT NBR 6120', '2019'),
  foreign('nbr-6123', 'ABNT NBR 6123', '2023'),
  foreign('nbr-15421', 'ABNT NBR 15421', '2023'),
  foreign('nbr-6118', 'ABNT NBR 6118', '2023'),
  foreign('nbr-8800', 'ABNT NBR 8800', '2024'),
  foreign('nbr-8800', 'ABNT NBR 8800', '2008', [], { status: 'superseded', supersededBy: '2024' }),
  foreign('ntc-criterios', 'NTC-Criterios y Acciones CDMX', '2023'),
  foreign('ntc-viento', 'NTC-Viento CDMX', '2023'),
  foreign('ntc-acero', 'NTC-Acero CDMX', '2023'),
  foreign('ntc-concreto', 'NTC-Concreto CDMX', '2023'),
  foreign('ntc-sismo', 'NTC-Sismo CDMX', '2023'),
  foreign('is-875-2', 'IS 875 (Part 2)', '1987'),
  foreign('is-456', 'IS 456', '2000'),
  foreign('is-875-3', 'IS 875 (Part 3)', '2015', [{ kind: 'amendment', id: 'Amd 1:2016' }, { kind: 'amendment', id: 'Amd 2:2020' }]),
  foreign('is-1893-1', 'IS 1893 (Part 1)', '2016', [{ kind: 'amendment', id: 'Amd 1:2017' }, { kind: 'amendment', id: 'Amd 2:2020' }]),
  foreign('nsr-10-b', 'NSR-10 Título B', '2010'),
  foreign('nsr-10-a', 'NSR-10 Título A', '2010'),
  foreign('e-020', 'E.020 Cargas', '2006'),
  foreign('e-030', 'E.030 Diseño Sismorresistente', '2026', [], { status: 'current' }),
  foreign('e-060', 'E.060 Concreto Armado', '2009'),
  foreign('e-090', 'E.090 Estructuras Metálicas', '2006'),
  foreign('nch-427-1', 'NCh 427/1 Construcción, estructuras de acero', '2016'),
  foreign('nch-427-2', 'NCh 427/2 Acero conformado en frío', '2019'),
  foreign('nbr-7190', 'ABNT NBR 7190-1', '2022'),
  foreign('nbr-14762', 'ABNT NBR 14762', '2010'),
  foreign('is-801', 'IS 801 Cold-Formed Light Gauge Steel', '1975'),
  foreign('bcp', 'BCP', '2021'),
  foreign('ds-60', 'DS 60 (V. y U.)', '2011', [], { status: 'current', newer: 'NCh 430:2026' }),
  foreign('nch-3171', 'NCh 3171', '2017'),
  foreign('nch-1537', 'NCh 1537', '2009'),
  foreign('nch-431', 'NCh 431', '2010'),
  foreign('nch-432', 'NCh 432', '2025'),
  foreign('nch-433', 'NCh 433', '2026'),
  foreign('nch-2369', 'NCh 2369', '2025'),
  foreign('apnb-1225002', 'APNB 1225002', '1'),
  foreign('apnb-1225003', 'APNB 1225003', '1'),
  foreign('nbds', 'NBDS', '2023'),
  foreign('tcvn-5574', 'TCVN 5574', '2018'),
  foreign('tcvn-2737', 'TCVN 2737', '2023'),
  foreign('sni-1726', 'SNI 1726', '2019'),
  foreign('sni-1727', 'SNI 1727', '2020'),
  foreign('sni-2847', 'SNI 2847', '2019'),
  foreign('sni-1729', 'SNI 1729', '2020'),
  foreign('qcvn-02', 'QCVN 02', '2022'),
  foreign('tcvn-9386-1', 'TCVN 9386-1', '2025'),
  { ...foreign('bnbc', 'BNBC', '2020'), inForce: { instrument: 'S.R.O. No. 55-Law/2020', effectiveFrom: '2021-02-11', published: '2021-02-11' } },
  foreign('nsr-10-c', 'NSR-10 Título C', '2010'),
  foreign('nsr-10-f', 'NSR-10 Título F', '2010'),
  foreign('codigo-estructural-a19', 'Código Estructural, Anejo 19', '2021'),
  foreign('codigo-estructural-a22', 'Código Estructural, Anejo 22', '2021'),
  foreign('ntc-it', 'NTC', '2018'),
  foreign('is-800', 'IS 800', '2007'),
  foreign('tms-402', 'TMS 402', '2016', [], { status: 'current', newer: '2022' }),
  foreign('tms-402', 'TMS 402', '2022'),
  foreign('en-1996-1-1', 'EN 1996-1-1', '2005', [], { status: 'current', newer: '2022' }),
  foreign('e070', 'E.070', '2006'),
  foreign('nds', 'NDS', '2018'),
  foreign('inpres-cirsoc-103-iii', 'INPRES-CIRSOC 103 Parte III', '2018'),
  foreign('inpres-cirsoc-103-iv', 'INPRES-CIRSOC 103 Parte IV', '2005'),
  foreign('cirsoc-302', 'CIRSOC 302', '2005'),
  foreign('cirsoc-601', 'CIRSOC 601', '2016'),
];

/** The code and edition each role option and sheet code stands for. */
export const OPTION_EDITION: Readonly<Record<string, { code: string; edition: string }>> = {
  'cirsoc101-2025-basis': { code: 'cirsoc-101', edition: '2025' },
  'cirsoc101-2005-basis': { code: 'cirsoc-101', edition: '2005' },
  'cirsoc101-2025-loads': { code: 'cirsoc-101', edition: '2025' },
  'cirsoc101-2005-loads': { code: 'cirsoc-101', edition: '2005' },
  'cirsoc101-2025-thermal': { code: 'cirsoc-101', edition: '2025' },
  'cirsoc102-2025': { code: 'cirsoc-102', edition: '2025' },
  'cirsoc102-2005': { code: 'cirsoc-102', edition: '2005' },
  'cirsoc104-2005': { code: 'cirsoc-104', edition: '2005' },
  'inpres103-2018': { code: 'inpres-cirsoc-103-i', edition: '2018' },
  'cirsoc': { code: 'cirsoc-201', edition: '2025' },
  'cirsoc-2005': { code: 'cirsoc-201', edition: '2005' },
  'cirsoc201-2025': { code: 'cirsoc-201', edition: '2025' },
  'cirsoc301-2018': { code: 'cirsoc-301', edition: '2018' },
  'en1990': { code: 'en-1990', edition: '2002' },
  'en1991-1-1': { code: 'en-1991-1-1', edition: '2002' },
  'en1991-1-3': { code: 'en-1991-1-3', edition: '2003' },
  'en1991-1-4': { code: 'en-1991-1-4', edition: '2005' },
  'en1998-1': { code: 'en-1998-1', edition: '2004' },
  'en1990-uk': { code: 'bs-en-1990', edition: 'NA 2004' },
  'en1991-1-1-uk': { code: 'bs-en-1991-1-1', edition: 'NA 2005' },
  'en1991-1-3-uk': { code: 'bs-en-1991-1-3', edition: 'NA 2005' },
  'en1991-1-4-uk': { code: 'bs-en-1991-1-4', edition: 'NA 2005' },
  'eurocode': { code: 'en-1992-1-1', edition: '2004' },
  'en1992-1-1': { code: 'en-1992-1-1', edition: '2004' },
  'bs-en1992-1-1': { code: 'bs-en-1992-1-1', edition: 'NA 2005' },
  'ce2021-concrete': { code: 'codigo-estructural-a19', edition: '2021' },
  'ce2021-steel': { code: 'codigo-estructural-a22', edition: '2021' },
  'ntc2018-concrete': { code: 'ntc-it', edition: '2018' },
  'ntc2018-steel': { code: 'ntc-it', edition: '2018' },
  'eurocode3': { code: 'en-1993-1-1', edition: '2005' },
  'asce7-22-basis': { code: 'asce-7', edition: '2022' },
  'asce7-22-loads': { code: 'asce-7', edition: '2022' },
  'asce7-22-wind': { code: 'asce-7', edition: '2022' },
  'asce7-22-snow': { code: 'asce-7', edition: '2022' },
  'asce7-22-seismic': { code: 'asce-7', edition: '2022' },
  'aci-aisc': { code: 'aci-318', edition: '2019' },
  'aci318-19': { code: 'aci-318', edition: '2019' },
  'aisc360-22': { code: 'aisc-360', edition: '2022' },
  'ts500-2000-basis': { code: 'ts-500', edition: '2000' },
  'ts500-2000': { code: 'ts-500', edition: '2000' },
  'ts498-1997-loads': { code: 'ts-498', edition: '1997' },
  'ts498-1997-wind': { code: 'ts-498', edition: '1997' },
  'ts498-1997-snow': { code: 'ts-498', edition: '1997' },
  'tbdy2018': { code: 'tbdy', edition: '2018' },
  'nec15-steel': { code: 'nec-se-ac', edition: '2015' },
  'cythye-2018': { code: 'cythye', edition: '2018' },
  'nec15-basis': { code: 'nec-se-cg', edition: '2015' },
  'nec15-loads': { code: 'nec-se-cg', edition: '2015' },
  'nec15-wind': { code: 'nec-se-cg', edition: '2015' },
  'nec15-hail': { code: 'nec-se-cg', edition: '2015' },
  'nec15-seismic': { code: 'nec-se-ds', edition: '2015' },
  'nbr8681-basis': { code: 'nbr-8681', edition: '2003' },
  'nbr6120-loads': { code: 'nbr-6120', edition: '2019' },
  'nbr6123-wind': { code: 'nbr-6123', edition: '2023' },
  'nbr15421-seismic': { code: 'nbr-15421', edition: '2023' },
  'ntc23-basis': { code: 'ntc-criterios', edition: '2023' },
  'ntc23-loads': { code: 'ntc-criterios', edition: '2023' },
  'ntc23-wind': { code: 'ntc-viento', edition: '2023' },
  'ntc23-hail': { code: 'ntc-criterios', edition: '2023' },
  'ntc-concreto-2023': { code: 'ntc-concreto', edition: '2023' },
  'ntc23-seismic': { code: 'ntc-sismo', edition: '2023' },
  'is456-basis': { code: 'is-456', edition: '2000' },
  'is456-2000': { code: 'is-456', edition: '2000' },
  'nbr6118-2023': { code: 'nbr-6118', edition: '2023' },
  'nsr10-c-2010': { code: 'nsr-10-c', edition: '2010' },
  'ds60-2011': { code: 'ds-60', edition: '2011' },
  'is875-loads': { code: 'is-875-2', edition: '1987' },
  'is875-3-wind': { code: 'is-875-3', edition: '2015' },
  'is1893-seismic': { code: 'is-1893-1', edition: '2016' },
  'nsr10-basis': { code: 'nsr-10-b', edition: '2010' },
  'nsr10-loads': { code: 'nsr-10-b', edition: '2010' },
  'nsr10-wind': { code: 'nsr-10-b', edition: '2010' },
  'nsr10-hail': { code: 'nsr-10-b', edition: '2010' },
  'nsr10-seismic': { code: 'nsr-10-a', edition: '2010' },
  'nsr10-f2': { code: 'nsr-10-f', edition: '2010' },
  'is800-2007': { code: 'is-800', edition: '2007' },
  'nbr7190-2022': { code: 'nbr-7190', edition: '2022' },
  'nbr8800-2024': { code: 'nbr-8800', edition: '2024' },
  'nbr8800-2008': { code: 'nbr-8800', edition: '2008' },
  'e090-2006': { code: 'e-090', edition: '2006' },
  'ntc-acero-2023': { code: 'ntc-acero', edition: '2023' },
  'nch427-2016': { code: 'nch-427-1', edition: '2016' },
  'e060-2009': { code: 'e-060', edition: '2009' },
  'e060-basis': { code: 'e-060', edition: '2009' },
  'e020-loads': { code: 'e-020', edition: '2006' },
  'e020-wind': { code: 'e-020', edition: '2006' },
  'e020-snow': { code: 'e-020', edition: '2006' },
  'e030-seismic': { code: 'e-030', edition: '2026' },
  'bnbc2020-concrete': { code: 'bnbc', edition: '2020' },
  'bnbc2020-steel': { code: 'bnbc', edition: '2020' },
  'bnbc2020-basis': { code: 'bnbc', edition: '2020' },
  'bnbc2020-loads': { code: 'bnbc', edition: '2020' },
  'bnbc2020-wind': { code: 'bnbc', edition: '2020' },
  'bnbc2020-seismic': { code: 'bnbc', edition: '2020' },
  'sni2847-2019': { code: 'sni-2847', edition: '2019' },
  'sni1729-2020': { code: 'sni-1729', edition: '2020' },
  'bcp2021-basis': { code: 'bcp', edition: '2021' },
  'bcp2021-loads': { code: 'bcp', edition: '2021' },
  'bcp2021-wind': { code: 'bcp', edition: '2021' },
  'bcp2021-seismic': { code: 'bcp', edition: '2021' },
  'nch3171-basis': { code: 'nch-3171', edition: '2017' },
  'nch1537-loads': { code: 'nch-1537', edition: '2009' },
  'nch432-wind': { code: 'nch-432', edition: '2025' },
  'nch431-snow': { code: 'nch-431', edition: '2010' },
  'nch433-seismic': { code: 'nch-433', edition: '2026' },
  'nch2369-seismic': { code: 'nch-2369', edition: '2025' },
  'nb1225002-basis': { code: 'apnb-1225002', edition: '1' },
  'nb1225002-loads': { code: 'apnb-1225002', edition: '1' },
  'nb1225003-wind': { code: 'apnb-1225003', edition: '1' },
  'nbds2023-seismic': { code: 'nbds', edition: '2023' },
  'tcvn5574-2018': { code: 'tcvn-5574', edition: '2018' },
  'tcvn2737-basis': { code: 'tcvn-2737', edition: '2023' },
  'tcvn2737-loads': { code: 'tcvn-2737', edition: '2023' },
  'tcvn2737-wind': { code: 'tcvn-2737', edition: '2023' },
  'tcvn9386-seismic': { code: 'tcvn-9386-1', edition: '2025' },
  'sni1726-basis': { code: 'sni-1726', edition: '2019' },
  'sni1726-seismic': { code: 'sni-1726', edition: '2019' },
  'sni1727-loads': { code: 'sni-1727', edition: '2020' },
  'sni1727-wind': { code: 'sni-1727', edition: '2020' },
  'masonry': { code: 'tms-402', edition: '2016' },
  'nds': { code: 'nds', edition: '2018' },
  'inpres103-iii-2018': { code: 'inpres-cirsoc-103-iii', edition: '2018' },
  'cirsoc601-2016': { code: 'cirsoc-601', edition: '2016' },
};

const byKey = new Map(CODE_EDITIONS.map((e) => [`${e.code} ${e.edition}`, e]));

export function codeEdition(code: string, edition: string): CodeEdition | undefined {
  return byKey.get(`${code} ${edition}`);
}

export function editionOfOption(adapterId: string): CodeEdition | undefined {
  const ref = OPTION_EDITION[adapterId];
  return ref ? codeEdition(ref.code, ref.edition) : undefined;
}

/** The editions of one code, latest first: the order the edition picker offers them in. */
export function editionsOfCode(code: string): CodeEdition[] {
  return CODE_EDITIONS.filter((e) => e.code === code).sort((a, b) => (a.status === b.status ? b.edition.localeCompare(a.edition) : a.status === 'current' ? -1 : 1));
}
