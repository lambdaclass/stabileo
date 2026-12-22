import { describe, expect, it } from 'vitest';
import { codeInputStatus } from '../nav-status';

describe('the value beside wind and seismic for a code with its own inputs', () => {
  it('reads the basic wind speed of the Eurocode, the UK NA map and ASCE 7', () => {
    expect(codeInputStatus('wind', { vb0: 26, terrain: 'III' })).toEqual({ symbol: 'vb,0', value: 26, kind: 'speed' });
    expect(codeInputStatus('wind', { vbMap: 22.5, altitude: 80 })).toEqual({ symbol: 'vb,map', value: 22.5, kind: 'speed' });
    expect(codeInputStatus('wind', { V: 51.4 })).toEqual({ symbol: 'V', value: 51.4, kind: 'speed' });
  });

  it('reads agR, SDS or SS for the seismic codes', () => {
    expect(codeInputStatus('seismic', { agR: 0.25, groundType: 'C' })?.symbol).toBe('agR');
    expect(codeInputStatus('seismic', { sds: 1.0, sd1: 0.6 })?.symbol).toBe('SDS');
    expect(codeInputStatus('seismic', { ss: 1.2, s1: 0.3 })?.symbol).toBe('SS');
  });

  it('is null while the field is empty, zero or the code (TS 498 wind) has no such value', () => {
    expect(codeInputStatus('wind', undefined)).toBeNull();
    expect(codeInputStatus('wind', { vb0: 0 })).toBeNull();
    expect(codeInputStatus('wind', { shape: 'general', directions: { x: true, y: true } })).toBeNull();
    expect(codeInputStatus('seismic', { agR: Number.NaN })).toBeNull();
  });
});

describe('ASCE 7 by its spectrum mode', () => {
  it('shows SDS = 2/3·SMS in MCE mode, not the design SDS left from before the switch', () => {
    expect(codeInputStatus('seismic', { spectrum: 'mce', sds: 1.0, sd1: 0.6, sms: 1.8, sm1: 0.9 })).toEqual({ symbol: 'SDS', value: 1.2, kind: 'plain' });
    expect(codeInputStatus('seismic', { spectrum: 'mce', sms: 1.5 })?.value).toBeCloseTo(1.0, 12);
  });
  it('shows nothing in MCE mode until SMS is typed, and the typed SDS back in design mode', () => {
    expect(codeInputStatus('seismic', { spectrum: 'mce', sds: 1.0 })).toBeNull();
    expect(codeInputStatus('seismic', { spectrum: 'design', sds: 0.8, sms: 1.8 })?.value).toBe(0.8);
  });
});

describe('NEC-15 by its zone', () => {
  it('reads Z from an NEC zone and region, and nothing from a zone field of another code', () => {
    expect(codeInputStatus('seismic', { zone: 'V', region: 'sierra' })).toEqual({ symbol: 'Z', value: 0.4, kind: 'plain' });
    expect(codeInputStatus('seismic', { zone: 'II' })).toBeNull();
    expect(codeInputStatus('seismic', { zone: 3, region: 'sierra' })).toBeNull();
  });

  it('reads Vb and Z from an IS city and town, or from the zones given', () => {
    expect(codeInputStatus('wind', { city: 'Delhi' })).toEqual({ symbol: 'Vb', value: 50, kind: 'speed' });
    expect(codeInputStatus('wind', { zone: 44 })).toEqual({ symbol: 'Vb', value: 44, kind: 'speed' });
    expect(codeInputStatus('wind', { zone: 45 })).toBeNull();
    expect(codeInputStatus('seismic', { town: 'Bhuj' })).toEqual({ symbol: 'Z', value: 0.36, kind: 'plain' });
    expect(codeInputStatus('seismic', { seismicZone: 'III' })).toEqual({ symbol: 'Z', value: 0.16, kind: 'plain' });
    expect(codeInputStatus('seismic', { town: 'Atlantis' })).toBeNull();
    expect(codeInputStatus('wind', { city: 'Atlantis', zone: 44 })).toBeNull();
    expect(codeInputStatus('seismic', { town: 'Atlantis', seismicZone: 'III' })).toBeNull();
  });

  it('reads V of the E.020 in km/h as a speed, and Z of an E.030 zone', () => {
    expect(codeInputStatus('wind', { speedKmh: 90 })).toEqual({ symbol: 'V', value: 25, kind: 'speed' });
    expect(codeInputStatus('seismic', { zone: 4, soil: 'S2' })).toEqual({ symbol: 'Z', value: 0.45, kind: 'plain' });
    expect(codeInputStatus('seismic', { zone: 7 })).toBeNull();
    expect(codeInputStatus('seismic', { district: 'LORETO/MAYNAS/IQUITOS' })).toEqual({ symbol: 'Z', value: 0.1, kind: 'plain' });
    expect(codeInputStatus('seismic', { district: 'LIMA/LIMA/ATLANTIS', zone: 4 })).toBeNull();
  });
});
