import table from './nch433-comunas.json';
import type { Zone } from './inputs';

const TREE = table as Readonly<Record<string, Readonly<Record<string, number>>>>;

/** NCh 433 Table 1, region to commune to seismic zone. It prints no zone for Ollagüe, Freirina and Antártica: those read Figure 1. */
export const REGIONS: readonly string[] = Object.keys(TREE);
export const comunasOf = (region: string): readonly string[] => (Object.hasOwn(TREE, region) ? Object.keys(TREE[region]!) : []);
export const comunaKey = (region: string, comuna: string): string => `${region}/${comuna}`;

export interface Comuna { region: string; comuna: string; zone: Zone }
export function comuna(key: string | undefined): Comuna | undefined {
  if (typeof key !== 'string') return undefined;
  const [region, name, ...rest] = key.split('/');
  if (rest.length || !region || !name || !comunasOf(region).includes(name)) return undefined;
  return { region, comuna: name, zone: TREE[region]![name] as Zone };
}
