import { canonicalJson, designFingerprint, hashString, unnamedFingerprint } from './design-fingerprint';
import { storedDesignData, withoutOffice } from './design-data';
import { concreteSheetOf } from './design-code-choice';
import { codeOfLoads, concreteCodeInForce } from '../rc-sheets/code-in-force';
import { regulationsStore } from './regulations.svelte';

/** The model's design inputs, the project's design data, bars adopted in the sheets among them, and the codes the sheets are designed and combined with. */
export function sheetsStateFingerprint(): string {
  const { rcSheets, ...own } = withoutOffice(storedDesignData());
  const { version: _version, code, adopted = {}, ...sheets }: Partial<NonNullable<typeof rcSheets>> = rcSheets ?? {};
  const { concrete, loads, seismic } = regulationsStore.roles;
  // A code stated in the sheets as the project's own is the same as none stated.
  const codes = [code === concreteSheetOf(concrete.adapterId) ? null : code ?? null, concrete.adapterId, loads.adapterId, seismic.adapterId];
  const inForce = concreteCodeInForce({ own: code, foreign: own.foreignCodes?.concrete, roles: regulationsStore.roles });
  // Only a code the loads do not name: an export recorded while they named it keeps its fingerprint.
  if ((inForce.from === 'role' || inForce.from === 'home') && inForce.code !== codeOfLoads(regulationsStore.roles).code) codes.push(inForce.code);
  return hashString(`${unnamedFingerprint()}|${canonicalJson({ own, adopted, sheets, codes })}`);
}

/** As the exports recorded in projects saved before the codes were read and names and the office's data left out. */
export const wholeStateFingerprint = (): string => hashString(`${designFingerprint()}|${canonicalJson(storedDesignData())}`);
