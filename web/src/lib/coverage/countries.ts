import type { CoverageArea } from './types';

export const EU_MEMBERS = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE'] as const;

const ARABIC = ['SA', 'EG', 'AE', 'IQ', 'JO', 'SY', 'LB', 'KW', 'QA', 'BH', 'OM', 'YE', 'PS', 'DZ', 'MA', 'TN', 'LY', 'SD', 'MR'];
const FRENCH_AFRICA = ['SN', 'CI', 'ML', 'BF', 'NE', 'TD', 'GN', 'BJ', 'TG', 'CD', 'CG', 'GA', 'CM', 'CF', 'MG', 'BI', 'DJ'];

export const LANGUAGE_COUNTRIES: Readonly<Record<string, readonly string[]>> = {
  es: ['ES', 'MX', 'AR', 'CO', 'PE', 'VE', 'CL', 'EC', 'GT', 'CU', 'BO', 'DO', 'HN', 'PY', 'SV', 'NI', 'CR', 'PA', 'UY', 'PR', 'GQ'],
  en: ['US', 'GB', 'CA', 'AU', 'NZ', 'IE', 'IN', 'PK', 'PH', 'NG', 'GH', 'KE', 'UG', 'TZ', 'ZA', 'ZM', 'ZW', 'BW', 'NA', 'MW', 'SL', 'LR', 'CM', 'RW', 'SS', 'LS', 'SZ', 'JM', 'BS', 'BZ', 'GY', 'TT', 'PG', 'FJ', 'SB', 'SG', 'MT'],
  pt: ['BR', 'PT', 'AO', 'MZ', 'GW', 'TL'],
  de: ['DE', 'AT', 'CH', 'LI'],
  fr: ['FR', 'BE', 'CH', 'LU', 'HT', ...FRENCH_AFRICA],
  tr: ['TR'],
  it: ['IT', 'CH', 'SM'],
  zh: ['CN', 'TW'],
  hu: ['HU'],
  nl: ['NL', 'BE', 'SR'],
  ru: ['RU', 'BY', 'KZ', 'KG'],
  id: ['ID'],
  ja: ['JP'],
  vi: ['VN'],
  ko: ['KR'],
  pl: ['PL'],
  fa: ['IR', 'AF', 'TJ'],
  ar: ARABIC,
};

const SECTION_REGIONS: Readonly<Record<string, readonly string[]>> = { EU: EU_MEMBERS, AU: ['AU', 'NZ'] };
const REGIONS: Readonly<Record<string, readonly string[]>> = { EU: EU_MEMBERS };

export function countriesOf(area: CoverageArea, key: string, country?: string): readonly string[] {
  if (area === 'languages') return LANGUAGE_COUNTRIES[key] ?? [];
  if (!country) return [];
  return (area === 'sections' ? SECTION_REGIONS : REGIONS)[country] ?? [country];
}
