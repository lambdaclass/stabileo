import { regulationsStore } from '../store/regulations.svelte';
import { steelSheetCode } from '../store/steel-sheets.svelte';
import type { SteelSheetCode } from '../steel-sheets/codes';
import { loadCodeFor } from '../codes/families';
import type { ImposedLoadCode } from '../codes/families/load-codes';
import { loadFamilyOfRegulations, type LoadFamilyChoice } from '../codes/families/stacks';
import { bindingLabel } from '../codes/roles';
import type { BridgeCode } from '../bridge/spec';
import { tp } from '../i18n';
import type { UnitSystem } from '../utils/units';
import { uiStore } from '../store/ui.svelte';
import { concreteRegion, DRAFT_CONCRETE } from './draft-concrete';
import { siteCodesOf, SITE_ROLES, type SiteCodes, type SiteRole } from './site';

/** What the assistant is told of the project it works on, read once per request: an answer is read by the codes it was asked under, whatever is on screen when it arrives. */
export interface ProjectAids {
  site: { codes: SiteCodes; titles: Partial<Record<SiteRole, string>> };
  /** The maintenance load of a roof by the project's loads code, kN/m² of plan, and that code. */
  roofLive: { kNm2: number; code: string };
  /** The structural steel taken when nobody says one: its id in `structural-grades`. */
  steelGrade: string;
  bridgeCode: BridgeCode;
  concrete: string;
  /** The concrete taken when nobody says one: its id in `non-metal-grades`. */
  concreteGrade: string;
  /** Whose grades a designation in more than one catalogue means. */
  region: string;
  leftHand: boolean;
  /** The adapter of the code its loads are combined by. */
  basis?: string;
  /** The units the project is read in, when they are not plain SI. */
  units?: UnitSystem;
  /** INPRES-CIRSOC 103's zones say where the seismic minimums apply; under other codes the assistant says so by the place. */
  inpresZones: boolean;
}

export const ROOF_LIVE_CIRSOC = 0.96;
/** The slope a roof's maintenance load is asked at before there is a roof: a shed's usual one, percent. */
const USUAL_SLOPE = 10;

function roofLiveOf(adapterId: string | null | undefined): ProjectAids['roofLive'] {
  const code = loadCodeFor(adapterId) as ImposedLoadCode | undefined;
  if (code?.role !== 'loads') return { kNm2: ROOF_LIVE_CIRSOC, code: '' };
  if (!code.roofLive) return { kNm2: ROOF_LIVE_CIRSOC, code: code.title };
  return { kNm2: Math.round(code.roofLive({ weight: 'light', atM2: 0, slopePercent: USUAL_SLOPE }).lr * 1000) / 1000, code: code.title };
}

const STEEL_GRADE: Record<SteelSheetCode, string> = {
  'cirsoc301-2018': 'iram-f24', 'aisc360-22': 'astm-a36', 'nsr10-f2': 'astm-a36', 'en1993-1-1': 'en-s275', 'is800-2007': 'is-e250', 'nbr8800-2024': 'nbr-mr250', 'nbr8800-2008': 'nbr-mr250', 'e090-2006': 'astm-a36', 'nch427-2016': 'astm-a36', 'ntc-acero-2023': 'astm-a36', 'bnbc2020-steel': 'astm-a36', 'nec15-steel': 'astm-a36', 'cythye-2018': 'en-s275', 'sni1729-2020': 'astm-a36', 'ce2021-steel': 'en-s275', 'ntc2018-steel': 'en-s275',
};

const BRIDGE: Partial<Record<LoadFamilyChoice, BridgeCode>> = { cirsoc: 'cirsoc801', eurocode: 'eurocode', uk: 'eurocode', turkey: 'eurocode' };

export function projectAids(): ProjectAids {
  const roles = regulationsStore.roles;
  const family = loadFamilyOfRegulations(roles);
  const codes = siteCodesOf(roles);
  const titles: Partial<Record<SiteRole, string>> = {};
  for (const role of SITE_ROLES) {
    const title = loadCodeFor(codes[role])?.title;
    if (title) titles[role] = title;
  }
  const concrete = bindingLabel(roles.concrete);
  const region = concreteRegion();
  return {
    site: { codes, titles },
    roofLive: roofLiveOf(roles.loads.adapterId),
    steelGrade: STEEL_GRADE[steelSheetCode()],
    bridgeCode: (family && BRIDGE[family]) ?? 'aashto',
    concrete: roles.concrete.adapterId ? tp(concrete.key, concrete.params as never) : '',
    concreteGrade: DRAFT_CONCRETE[region]!,
    region,
    leftHand: uiStore.axisConvention3D === 'leftHand',
    ...(roles.basis.adapterId ? { basis: roles.basis.adapterId } : {}),
    ...(uiStore.unitSystem === 'SI' ? {} : { units: uiStore.unitSystem }),
    inpresZones: codes.seismic === 'inpres103-2018',
  };
}
