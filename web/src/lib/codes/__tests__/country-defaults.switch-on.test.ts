import { describe, expect, it } from 'vitest';
import { jurisdictionOfCountry, regulationsForCountry } from '../country-defaults';
import { REGULATION_ROLES, roleUsable, validateStack, type RegulationRole } from '../roles';

const ids = (country: string) => Object.fromEntries(REGULATION_ROLES.map((r) => [r, regulationsForCountry(country)[r].adapterId])) as Record<RegulationRole, string | null>;

describe('a new project starts from the codes of its country', () => {
  it('Argentina: CIRSOC and INPRES-CIRSOC in every role', () => {
    expect(ids('AR')).toEqual({
      basis: 'cirsoc101-2025-basis', loads: 'cirsoc101-2025-loads', wind: 'cirsoc102-2025', snow: 'cirsoc104-2005',
      seismic: 'inpres103-2018', thermal: 'cirsoc101-2025-thermal', concrete: 'cirsoc', steel: 'cirsoc301-2018',
      masonry: 'inpres103-iii-2018', timber: 'cirsoc601-2016',
    });
  });

  it('the United States: ASCE 7-22, ACI 318 and AISC 360; no thermal code of its own; masonry and timber by the only codes Stabileo checks them to', () => {
    expect(ids('US')).toEqual({
      basis: 'asce7-22-basis', loads: 'asce7-22-loads', wind: 'asce7-22-wind', snow: 'asce7-22-snow',
      seismic: 'asce7-22-seismic', thermal: null, concrete: 'aci-aisc', steel: 'aisc360-22', masonry: 'inpres103-iii-2018', timber: 'cirsoc601-2016',
    });
  });

  it('a CEN member: the Eurocodes, and for masonry and timber the codes Stabileo checks them to', () => {
    for (const c of ['DE', 'FR']) {
      expect(ids(c)).toMatchObject({ basis: 'en1990', loads: 'en1991-1-1', wind: 'en1991-1-4', snow: 'en1991-1-3', seismic: 'en1998-1', concrete: 'eurocode', steel: 'eurocode3', masonry: 'inpres103-iii-2018', timber: 'cirsoc601-2016' });
    }
  });

  it('Spain and Italy: the Eurocodes for the loads, their own code for concrete and steel', () => {
    const loads = { basis: 'en1990', loads: 'en1991-1-1', wind: 'en1991-1-4', snow: 'en1991-1-3', seismic: 'en1998-1' };
    expect(ids('ES')).toMatchObject({ ...loads, concrete: 'ce2021-concrete', steel: 'ce2021-steel' });
    expect(ids('IT')).toMatchObject({ ...loads, concrete: 'ntc2018-concrete', steel: 'ntc2018-steel' });
    for (const c of ['ES', 'IT']) expect(validateStack(regulationsForCountry(c)).problems.filter((p) => p.key === 'regulations.problem.materialFamilyDiffers').flatMap((p) => p.roles), c).not.toEqual(expect.arrayContaining(['concrete']));
  });

  it('the United Kingdom: the UK annexes, no seismic code in its family, Eurocode 3 for steel', () => {
    expect(ids('GB')).toMatchObject({ basis: 'en1990-uk', loads: 'en1991-1-1-uk', wind: 'en1991-1-4-uk', snow: 'en1991-1-3-uk', seismic: null, concrete: 'bs-en1992-1-1', steel: 'eurocode3' });
  });

  it('Türkiye: TS 500, TS 498 and TBDY 2018, and ÇYTHYE for steel', () => {
    expect(ids('TR')).toMatchObject({ basis: 'ts500-2000-basis', loads: 'ts498-1997-loads', seismic: 'tbdy2018', concrete: 'ts500-2000', steel: 'cythye-2018' });
  });

  it('Ecuador: NEC-15 for the loads, ACI 318 and AISC 360 for design', () => {
    expect(ids('EC')).toMatchObject({ basis: 'nec15-basis', loads: 'nec15-loads', wind: 'nec15-wind', snow: 'nec15-hail', seismic: 'nec15-seismic', thermal: null, concrete: 'aci-aisc', steel: 'nec15-steel' });
  });

  it('Brazil: ABNT NBR for the loads, no snow code in its family, NBR 6118 for concrete and NBR 8800 for steel', () => {
    expect(ids('BR')).toMatchObject({ basis: 'nbr8681-basis', loads: 'nbr6120-loads', wind: 'nbr6123-wind', snow: null, seismic: 'nbr15421-seismic', thermal: null, concrete: 'nbr6118-2023', steel: 'nbr8800-2024', timber: 'nbr7190-2022' });
  });

  it('Mexico: the NTC of Mexico City for the loads, ACI 318 and AISC 360 for design', () => {
    expect(ids('MX')).toMatchObject({ basis: 'ntc23-basis', loads: 'ntc23-loads', wind: 'ntc23-wind', snow: 'ntc23-hail', seismic: 'ntc23-seismic', thermal: null, concrete: 'ntc-concreto-2023', steel: 'ntc-acero-2023' });
  });

  it('India: IS 875 Parts 2 and 3, IS 1893 and IS 456 / IS 800 for the loads, IS 456 for concrete and IS 800 for steel, no snow code in its family yet', () => {
    expect(ids('IN')).toMatchObject({ basis: 'is456-basis', loads: 'is875-loads', wind: 'is875-3-wind', snow: null, seismic: 'is1893-seismic', thermal: null, concrete: 'is456-2000', steel: 'is800-2007' });
    const differs = validateStack(regulationsForCountry('IN')).problems.filter((p) => p.key === 'regulations.problem.materialFamilyDiffers').flatMap((p) => p.roles);
    expect(differs, 'IS 456 and IS 800 share the IS load factors').not.toContain('concrete');
    expect(differs).not.toContain('steel');
  });

  it('Colombia: the NSR-10 for the loads, the earthquake and steel (Título F.2) and concrete (Título C)', () => {
    expect(ids('CO')).toMatchObject({ basis: 'nsr10-basis', loads: 'nsr10-loads', wind: 'nsr10-wind', snow: 'nsr10-hail', seismic: 'nsr10-seismic', thermal: null, concrete: 'nsr10-c-2010', steel: 'nsr10-f2' });
  });

  it('Peru: the RNE, E.020 and E.030 for the loads and the earthquake, E.060 or E.090 to combine, E.060 and E.090 for design', () => {
    expect(ids('PE')).toMatchObject({ basis: 'e060-basis', loads: 'e020-loads', wind: 'e020-wind', snow: 'e020-snow', seismic: 'e030-seismic', thermal: null, concrete: 'e060-2009', steel: 'e090-2006' });
  });

  it('Bangladesh: the BNBC 2020 for the loads, wind, earthquake and combinations, ACI 318 and AISC 360 for design', () => {
    expect(ids('BD')).toMatchObject({ basis: 'bnbc2020-basis', loads: 'bnbc2020-loads', wind: 'bnbc2020-wind', snow: null, seismic: 'bnbc2020-seismic', thermal: null, concrete: 'bnbc2020-concrete', steel: 'bnbc2020-steel' });
  });

  it('Pakistan: the BCP 2021 for the loads, wind, earthquake and combinations, ACI 318 and AISC 360 for design', () => {
    expect(ids('PK')).toMatchObject({ basis: 'bcp2021-basis', loads: 'bcp2021-loads', wind: 'bcp2021-wind', snow: null, seismic: 'bcp2021-seismic', thermal: null, concrete: 'aci-aisc', steel: 'aisc360-22' });
  });

  it('Chile: the NCh for the loads, wind, snow, earthquake and combinations, DS 60 for concrete and NCh 427/1 for steel', () => {
    expect(ids('CL')).toMatchObject({ basis: 'nch3171-basis', loads: 'nch1537-loads', wind: 'nch432-wind', snow: 'nch431-snow', seismic: 'nch433-seismic', thermal: null, concrete: 'ds60-2011', steel: 'nch427-2016' });
  });

  it('Bolivia: the NB for the loads, wind and combinations and the NBDS for the earthquake, ACI 318 and AISC 360 for design', () => {
    expect(ids('BO')).toMatchObject({ basis: 'nb1225002-basis', loads: 'nb1225002-loads', wind: 'nb1225003-wind', snow: null, seismic: 'nbds2023-seismic', thermal: null, concrete: 'aci-aisc', steel: 'aisc360-22' });
  });

  it('Vietnam: TCVN 2737 for the loads, wind and combinations and TCVN 9386-1 for the earthquake, TCVN 5574 for the concrete', () => {
    expect(ids('VN')).toMatchObject({ basis: 'tcvn2737-basis', loads: 'tcvn2737-loads', wind: 'tcvn2737-wind', snow: null, seismic: 'tcvn9386-seismic', thermal: null, concrete: 'tcvn5574-2018', steel: 'eurocode3' });
  });

  it('Indonesia: SNI 1727 for the loads and wind, SNI 1726 for the earthquake and combinations, SNI 2847 for concrete and SNI 1729 for steel', () => {
    expect(ids('ID')).toMatchObject({ basis: 'sni1726-basis', loads: 'sni1727-loads', wind: 'sni1727-wind', snow: null, seismic: 'sni1726-seismic', thermal: null, concrete: 'sni2847-2019', steel: 'sni1729-2020' });
  });

  it('a country whose codes Stabileo has not adapted yet takes the American ones', () => {
    for (const c of ['JP', 'CN', 'ZA', 'NG']) {
      expect(jurisdictionOfCountry(c).id).toBe('US');
      expect(ids(c)).toEqual(ids('US'));
    }
  });

  it('every role bound starts applied, the stack valid, and a seismic code waiting only for its site data', () => {
    for (const c of [
      'AR',
      'US',
      'DE',
      'GB',
      'TR',
      'JP',
      'EC',
      'BR',
      'MX',
      'IN',
      'CO',
      'PE',
      'BD',
      'PK',
      'CL',
      'BO',
      'VN',
      'ID',
    ]) {
      const reg = regulationsForCountry(c);
      expect(validateStack(reg).ok, c).toBe(true);
      for (const r of REGULATION_ROLES) if (reg[r].adapterId) expect(reg[r].state, `${c} ${r}`).toBe('applied');
      expect(roleUsable(reg, 'basis'), c).toBe(true);
    }
    expect(regulationsForCountry('AR').seismic.configComplete).toBe(false);
  });
});
