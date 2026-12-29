import type { StoredRcSheets } from '../rc-sheets/types';
import { concreteSheetOf, steelSheetOf } from './design-code-choice';
import { designData } from './design-data';
import { canonicalJson, hashString } from './design-fingerprint';
import { regulationsStore } from './regulations.svelte';

/** What the checks read from the project apart from its model: its codes, its design data and the bars set by hand. A proposal adopted as it was checked is no change. */
export function designBasis(): string {
  const { rcSheets, steelSheets, sheets: _sheets, budget: _budget, federation: _federation, site: _site, architecture: _architecture, exchange: _exchange, listings: _listings, loadBasis: _loadBasis, buildingMaterials: _materials, frameToleranceMm: _tolerance, ...own } = designData();
  const { version: _version, code: rcCode, adopted, edited, schedule: _schedule, fixedPoints: _fixed, adoptedCode: _code, adoptedSeismic: _seismic, adoptedLogic: _logic, adoptedBasis: _basis, adoptedFoundationBasis: _foundation, ...rc }: Partial<StoredRcSheets> = rcSheets ?? {};
  const { cut: _cut, code: steelCode, ...steel } = steelSheets ?? {};
  const roles = regulationsStore.roles;
  const byHand = (edited ?? []).map((k) => [k, adopted?.[k] ?? null]);
  const codes = Object.entries(roles).map(([role, r]) => [role, r?.adapterId ?? null]);
  // A code stated in the sheets as the project's own is the same as none stated.
  const stated = [rcCode === concreteSheetOf(roles.concrete.adapterId) ? undefined : rcCode, steelCode === steelSheetOf(roles.steel.adapterId) ? undefined : steelCode];
  return hashString(canonicalJson({ own, rc, steel, byHand, codes, stated }));
}
