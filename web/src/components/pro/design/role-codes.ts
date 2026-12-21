import { editionOfOption, OPTION_EDITION } from '../../../lib/codes/editions';
import { jurisdictionOfOption } from '../../../lib/codes/jurisdictions';
import type { RoleOption } from '../../../lib/codes/roles';
import type { RoleSelectOption } from './role-select-options';

/**
 * A role's options grouped by the code they are editions of, for the panel's code and edition pickers. `pick` is
 * the option the code picker selects: the bound one when the code is bound, else its first selectable edition.
 */
export interface CodeChoice {
  code: string;
  name: string;
  /** The country or region the code belongs to (`jurisdictions.ts`), for the flag and name in front of it. */
  region?: string;
  editions: EditionChoice[];
  pick: string;
  selectable: boolean;
}

export interface EditionChoice {
  adapterId: string;
  edition: string;
  status: 'current' | 'superseded';
  /** Offered but not choosable: an edition whose text is missing, a code not built, a load code with no module. */
  disabled: boolean;
  noModule: boolean;
}

const codeOf = (o: RoleOption) => OPTION_EDITION[o.adapterId]?.code ?? o.adapterId;

export function roleCodes(options: readonly RoleSelectOption[], later: readonly RoleOption[], bound: string | null | undefined): CodeChoice[] {
  const groups = new Map<string, EditionChoice[]>();
  const add = (o: RoleOption, disabled: boolean, noModule: boolean) => {
    const e = editionOfOption(o.adapterId);
    const list = groups.get(codeOf(o)) ?? [];
    if (list.some((x) => x.adapterId === o.adapterId)) return;
    const edition = e?.edition ?? String(o.edition);
    const twin = list.findIndex((x) => x.edition === edition);
    const entry: EditionChoice = { adapterId: o.adapterId, edition, status: e?.status === 'superseded' ? 'superseded' : 'current', disabled, noModule };
    if (twin >= 0) { if (o.adapterId === bound || (list[twin]!.adapterId !== bound && list[twin]!.disabled && !disabled)) list[twin] = entry; }
    else list.push(entry);
    groups.set(codeOf(o), list);
  };
  for (const { option, noModule } of options) add(option, noModule, noModule);
  for (const o of later) add(o, true, false);
  return [...groups].map(([code, editions]) => {
    const sorted = [...editions].sort((a, b) => (a.status === b.status ? b.edition.localeCompare(a.edition) : a.status === 'current' ? -1 : 1));
    const own = sorted.find((e) => e.adapterId === bound);
    const first = sorted.find((e) => !e.disabled) ?? sorted[0]!;
    const name = editionOfOption(sorted[0]!.adapterId)?.name ?? code;
    const region = sorted.map((e) => jurisdictionOfOption(e.adapterId)?.id).find((r) => r !== undefined);
    return { code, name, ...(region ? { region } : {}), editions: sorted, pick: (own ?? first).adapterId, selectable: sorted.some((e) => !e.disabled) };
  });
}

export const choiceOf = (codes: readonly CodeChoice[], adapterId: string | null | undefined): CodeChoice | undefined =>
  adapterId ? codes.find((c) => c.editions.some((e) => e.adapterId === adapterId)) : undefined;
