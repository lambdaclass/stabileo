import { describe, it, expect } from 'vitest';
import { adminDay, countryName, formatAgo, placeLabel, placeShort } from '../format';
import { i18n } from '../../lib/i18n';

const NOW = Date.parse('2026-12-03T12:00:00Z');

describe('admin formatting', () => {
  it('takes the day in Buenos Aires, where the evening is already tomorrow in UTC', () => {
    expect(adminDay('2026-12-03T23:30:00Z')).toBe('2026-12-03');
    expect(adminDay('2026-12-04T02:59:59Z')).toBe('2026-12-03');
    expect(adminDay('2026-12-04T03:00:00Z')).toBe('2026-12-04');
    expect(adminDay(Date.parse('2026-12-04T03:00:00Z') - 1)).toBe('2026-12-03');
  });

  it('says how long ago, in the largest whole unit', () => {
    i18n.locale = 'en';
    expect(formatAgo('2026-12-03T11:59:40Z', NOW)).toBe('this minute');
    expect(formatAgo('2026-12-03T09:00:00Z', NOW)).toBe('3 hours ago');
    expect(formatAgo('2026-12-02T12:00:00Z', NOW)).toBe('yesterday');
    expect(formatAgo('2026-11-03T12:00:00Z', NOW)).toBe('last month');
  });

  it('reads a missing time as never and returns a bad one as given', () => {
    i18n.locale = 'en';
    expect(formatAgo(null, NOW)).toBe('Never');
    expect(formatAgo('not a date', NOW)).toBe('not a date');
  });

  it('names a place by city, region and country, without repeating a city that is its region', () => {
    i18n.locale = 'en';
    const laPlata = { country: 'AR', region: 'Buenos Aires', city: 'La Plata', lat: -34.9, lon: -57.9 };
    expect(placeLabel(laPlata)).toBe('La Plata, Buenos Aires, Argentina');
    expect(placeLabel({ ...laPlata, city: 'Buenos Aires' })).toBe('Buenos Aires, Argentina');
    expect(placeLabel({ country: 'US', region: null, city: null, lat: null, lon: null })).toBe('United States');
    expect(placeLabel(null)).toBe('—');
    expect(placeShort(laPlata)).toBe('La Plata · AR');
    expect(placeShort({ ...laPlata, city: null })).toBe('Argentina');
  });

  it('names a country in the admin’s language', () => {
    i18n.locale = 'es';
    expect(countryName('DE')).toBe('Alemania');
    i18n.locale = 'en';
  });
});
