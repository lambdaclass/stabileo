import { bindRole, REGULATION_ROLES, type ProjectRegulations } from '../../codes/roles';
import { siteCodesOf, SITE_ROLES, type Site, type SiteCodes } from '../site';
import type { ProjectLoadCodes } from '../shed/skeleton';

/** Codes that print their combinations apart for steel and for concrete: a steel structure takes steel's. */
const STEEL_TABLE: Readonly<Record<string, { concrete: string; steel: string }>> = {
  'is456-basis': { concrete: 'is456', steel: 'is800' }, 'nbr8681-basis': { concrete: 'nbr6118', steel: 'nbr8800' }, 'e060-basis': { concrete: 'e060', steel: 'e090' },
};

const savedInput = (reg: ProjectRegulations, role: 'basis'): Record<string, unknown> => {
  const saved = (reg[role].settings as { codeInput?: unknown } | undefined)?.codeInput;
  return typeof saved === 'object' && saved !== null ? { ...(saved as Record<string, unknown>) } : {};
};

/** The basis code's own settings for a steel structure at a site: the project's, with the site's use of the building. */
export function steelBasisInput(reg: ProjectRegulations, site: Site | undefined): Record<string, unknown> | null {
  const id = reg.basis.adapterId;
  if (!id) return null;
  const saved = savedInput(reg, 'basis'), tables = STEEL_TABLE[id];
  const input = { ...saved, ...(tables && (saved.table ?? tables.concrete) === tables.concrete ? { table: tables.steel } : {}), ...(site?.codes[id] ?? {}) };
  return Object.keys(input).length ? input : null;
}

/** The project's codes as the load generator takes them at a site: a role the project leaves unbound takes its family's, and one it has yet to confirm is read as it stands. */
export function loadCodesAt(reg: ProjectRegulations, site: Site | undefined): ProjectLoadCodes {
  const codes: SiteCodes = siteCodesOf(reg);
  const regulations = Object.fromEntries(REGULATION_ROLES.map((r) => [r, reg[r]])) as ProjectRegulations;
  for (const role of [...SITE_ROLES, 'loads'] as const) {
    const id = role === 'loads' ? reg.loads.adapterId : codes[role];
    if (id) regulations[role] = { ...bindRole(role, id), state: 'applied', configComplete: true, appliedAtRevision: 0 };
  }
  const basis = steelBasisInput(reg, site);
  return { regulations, codeInputs: { ...(site?.codes ?? {}), ...(basis && reg.basis.adapterId ? { [reg.basis.adapterId]: basis } : {}) } };
}
