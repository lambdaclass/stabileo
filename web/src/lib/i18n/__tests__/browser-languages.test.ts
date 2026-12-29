import { describe, expect, it } from 'vitest';
import { placedLanguages } from '../browser-languages';
import { countryOf } from '../user-country';
import { detectVariant } from '../variants/registry';

const BA = 'America/Argentina/Buenos_Aires';
const country = (languages: string[], zone: string, locale = 'es') => countryOf(locale, '', placedLanguages(languages, zone));

describe('the country behind the languages a browser reports', () => {
  it.each([
    [BA, 'AR'], ['America/Buenos_Aires', 'AR'], ['America/Argentina/Cordoba', 'AR'], ['America/Montevideo', 'UY'],
    ['America/Santiago', 'CL'], ['America/Lima', 'PE'], ['America/Bogota', 'CO'], ['America/Mexico_City', 'MX'],
    ['America/Tijuana', 'MX'], ['Europe/Madrid', 'ES'], ['America/Guayaquil', 'EC'],
  ])('a phone set to «Español (Estados Unidos)» in %s works in %s', (zone, expected) => {
    expect(country(['es-US', 'es', 'en-US'], zone)).toBe(expected);
    expect(country(['es-419'], zone)).toBe(expected);
    expect(country(['es'], zone)).toBe(expected);
  });

  it('is the United States where the clock is there too', () => {
    for (const zone of ['America/New_York', 'America/Los_Angeles', 'America/Indiana/Knox', 'Pacific/Honolulu']) expect(country(['es-US'], zone)).toBe('US');
  });

  it('with a clock that says nothing, is the country of the variant shown', () => {
    for (const zone of ['UTC', '', 'Asia/Tokyo']) {
      const languages = placedLanguages(['es-US'], zone);
      expect(countryOf('es', '', languages)).toBe('AR');
      expect(detectVariant('es', languages)?.region).toBe('AR');
    }
  });

  it('shows the words of the same country as its codes', () => {
    const languages = placedLanguages(['es-US'], 'America/Mexico_City');
    expect([countryOf('es', '', languages), detectVariant('es', languages)?.region]).toEqual(['MX', 'MX']);
  });

  it('leaves a country the browser does name, and every other language, as they came', () => {
    for (const tags of [['es-VE'], ['es-ES', 'en-US'], ['en-US', 'en'], ['pt-BR'], ['de']]) expect(placedLanguages(tags, BA)).toEqual(tags);
    expect(country(['en-US', 'es-US'], BA, 'en')).toBe('US');
  });
});
