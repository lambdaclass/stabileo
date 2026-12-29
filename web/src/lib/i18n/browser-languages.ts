const zones = (region: string, ...names: string[]): Array<[string, string]> => names.map((n) => [n, region]);

/** Time zones of the countries where Spanish is read, by IANA name, former names included. */
const SPANISH_ZONES: ReadonlyMap<string, string> = new Map([
  ...zones('AR', 'America/Buenos_Aires', 'America/Cordoba', 'America/Rosario', 'America/Catamarca', 'America/Jujuy', 'America/Mendoza'),
  ...zones('UY', 'America/Montevideo'),
  ...zones('CL', 'America/Santiago', 'America/Punta_Arenas', 'America/Coyhaique', 'Pacific/Easter', 'Chile/Continental', 'Chile/EasterIsland'),
  ...zones('PE', 'America/Lima'),
  ...zones('CO', 'America/Bogota'),
  ...zones('MX', 'America/Mexico_City', 'America/Cancun', 'America/Merida', 'America/Monterrey', 'America/Matamoros', 'America/Chihuahua',
    'America/Ciudad_Juarez', 'America/Ojinaga', 'America/Mazatlan', 'America/Bahia_Banderas', 'America/Hermosillo', 'America/Tijuana',
    'America/Ensenada', 'America/Santa_Isabel', 'Mexico/General', 'Mexico/BajaSur', 'Mexico/BajaNorte'),
  ...zones('ES', 'Europe/Madrid', 'Africa/Ceuta', 'Atlantic/Canary'),
  ...zones('VE', 'America/Caracas'),
  ...zones('EC', 'America/Guayaquil', 'Pacific/Galapagos'),
  ...zones('BO', 'America/La_Paz'),
  ...zones('PY', 'America/Asuncion'),
  ...zones('CR', 'America/Costa_Rica'),
  ...zones('PA', 'America/Panama'),
  ...zones('GT', 'America/Guatemala'),
  ...zones('HN', 'America/Tegucigalpa'),
  ...zones('SV', 'America/El_Salvador'),
  ...zones('NI', 'America/Managua'),
  ...zones('DO', 'America/Santo_Domingo'),
  ...zones('CU', 'America/Havana', 'Cuba'),
  ...zones('PR', 'America/Puerto_Rico'),
]);

const US_ZONES = /^(US\/|America\/(Indiana|Kentucky|North_Dakota)\/|America\/(New_York|Detroit|Chicago|Menominee|Denver|Boise|Phoenix|Los_Angeles|Anchorage|Juneau|Sitka|Metlakatla|Yakutat|Nome|Adak|Indianapolis|Louisville)$|Pacific\/Honolulu$)/;

const spanishCountryOf = (zone: string): string | undefined => (zone.startsWith('America/Argentina/') ? 'AR' : SPANISH_ZONES.get(zone));

/**
 * The browser's languages with the country each names. Android phones sold across Latin America come set to
 * «Español (Estados Unidos)», and others to Spanish with no country or es-419: there the clock's time zone says
 * the country, and es-US stands only where the zone is one of the United States.
 */
export function placedLanguages(languages: readonly string[], timeZone: string): string[] {
  return languages.map((tag) => {
    const [lang, ...rest] = tag.split(/[-_]/);
    if (lang?.toLowerCase() !== 'es') return tag;
    const region = rest.find((part) => /^[a-z]{2}$/i.test(part))?.toUpperCase();
    if (region && region !== 'US') return tag;
    const country = spanishCountryOf(timeZone);
    if (country) return `es-${country}`;
    return region === 'US' && !US_ZONES.test(timeZone) ? 'es' : tag;
  });
}

export function reportedLanguages(): string[] {
  if (typeof navigator === 'undefined') return [];
  return (navigator.languages ?? [navigator.language]).filter((tag): tag is string => typeof tag === 'string');
}

export function browserLanguages(): string[] {
  let zone = '';
  try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? ''; } catch { zone = ''; }
  return placedLanguages(reportedLanguages(), zone);
}
