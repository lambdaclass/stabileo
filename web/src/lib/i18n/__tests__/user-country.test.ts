import { describe, expect, it } from 'vitest';
import { countryOf } from '../user-country';

describe('the country a person works in', () => {
  it('is the regional variant chosen for the language read', () => {
    expect(countryOf('es', 'es-MX', [])).toBe('MX');
    expect(countryOf('en', 'en-GB', ['en-US'])).toBe('GB');
  });

  it('else a region the browser names for that language', () => {
    expect(countryOf('de', '', ['es-AR', 'de-AT'])).toBe('AT');
    expect(countryOf('en', '', ['en-UK'])).toBe('GB');
  });

  it("else the language's own country, and the United States for one with none", () => {
    expect(countryOf('fr', '', ['es-AR'])).toBe('FR');
    expect(countryOf('tr', '', [])).toBe('TR');
    expect(countryOf('xx', '', [])).toBe('US');
  });

  it('with no variant chosen, the browser decides, and a Spanish reader it says nothing of is taken for Argentina', () => {
    expect(countryOf('es', '', ['es-VE'])).toBe('VE');
    expect(countryOf('es', '', ['es'])).toBe('AR');
    expect(countryOf('en', '', ['en-NG'])).toBe('NG');
    expect(countryOf('es', 'es-AR', ['es-ES']), 'Argentina chosen by hand').toBe('AR');
  });

  it('ignores a variant of another language', () => {
    expect(countryOf('de', 'es-MX', [])).toBe('DE');
  });
});
