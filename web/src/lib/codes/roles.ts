/**
 * Code-neutral project regulation stack.
 *
 * ── What this replaces ─────────────────────────────────────────
 *
 * The first attempt hardcoded CIRSOC into the product: a "Design regulations" panel with
 * three CIRSOC-specific edition dropdowns, a separate hardcoded "Seismic — INPRES-CIRSOC
 * 103" tab, and a design-code dropdown that listed both CIRSOC 201 adapters under the
 * identical label "CIRSOC 201". A user could not tell the two apart, could not reach
 * CIRSOC 103 through the regulation surface at all, and could not express a mixed stack.
 *
 * The model here is roles, not codes. A project binds ONE adapter to each role it needs.
 * Whether that adapter is Argentine, European or American is not the product's business.
 *
 * ── Roles ──────────────────────────────────────────────────────
 *
 * basis    load basis, actions and combination rules      (e.g. CIRSOC 101, EN 1990)
 * loads    imposed and permanent load magnitudes          (e.g. CIRSOC 101, EN 1991-1-1)
 * wind     wind actions                                    (e.g. CIRSOC 102, EN 1991-1-4)
 * seismic  seismic actions and seismic detailing           (e.g. INPRES-CIRSOC 103)
 * thermal  temperature and restraint actions                (e.g. CIRSOC 101 §2.3.4, EN 1991-1-5)
 * concrete reinforced concrete design                      (e.g. CIRSOC 201, EC2)
 * steel    structural steel design                         (e.g. CIRSOC 301, EC3)
 * masonry  masonry design
 * timber   timber design
 *
 * `basis` and `loads` are separate on purpose: EN 1990 supplies combinations while
 * EN 1991-1-1 supplies the magnitudes, and a project may legitimately mix them.
 *
 * Pure: no store, no runes.
 */

import { unifiedPlates } from '../features';
import type {
  ClauseRef, EditionAvailability, RegulationEdition, RegulationId,
} from './regulation';
import { findRegulation, isAvailable } from './regulation';
import type { Maturity } from './maturity';
import { msg, type EngineMessage, type MessageParam } from './message';

// ─── Roles ───────────────────────────────────────────────────────

export const REGULATION_ROLES = [
  'basis', 'loads', 'wind', 'snow', 'seismic', 'thermal', 'concrete', 'steel', 'masonry', 'timber',
] as const;
export type RegulationRole = (typeof REGULATION_ROLES)[number];

/** Roles whose configuration affects generated loads, and therefore the analysis. */
export const LOAD_AFFECTING_ROLES: readonly RegulationRole[] =
  Object.freeze(['basis', 'loads', 'wind', 'snow', 'seismic', 'thermal']);

/** Roles that only affect member design, not the forces. */
export const DESIGN_ONLY_ROLES: readonly RegulationRole[] =
  Object.freeze(['concrete', 'steel', 'masonry', 'timber']);

export function isLoadAffecting(role: RegulationRole): boolean {
  return LOAD_AFFECTING_ROLES.includes(role);
}

// ─── Catalogue ───────────────────────────────────────────────────

/**
 * One selectable option for one role.
 *
 * `maturity` is the honest claim. An `UNSUPPORTED` option stays visible so a user can see
 * that the role exists and what may arrive later, but it can never be applied — see
 * `validateStack`. Listing it is a roadmap signal, not an implementation claim.
 */
export interface RoleOption {
  /** Stable id, unique across the catalogue. */
  adapterId: string;
  role: RegulationRole;
  /** Regulation identity, when it maps onto a known regulation. */
  regulation?: RegulationId;
  edition: RegulationEdition | string;
  /**
   * i18n key of the regulation's name, WITHOUT the edition.
   *
   * The rendered label is `t(nameKey)` with `{edition}` interpolated, so the two CIRSOC 201
   * adapters read "CIRSOC 201 (2025)" and "CIRSOC 201 (2005)" — the duplicate-label defect
   * is fixed structurally, because `edition` is part of the template rather than something
   * a catalogue author has to remember to type.
   *
   * A regulation's *name* is a proper noun and is the same in every locale; the surrounding
   * template is not, which is why this is a key and not a literal.
   */
  nameKey: string;
  /** Regulation family, for the compatibility rules. */
  family: 'cirsoc' | 'eurocode' | 'aci-aisc' | 'turkey' | 'ecuador' | 'brazil' | 'mexico' | 'india' | 'colombia' | 'peru' | 'bangladesh' | 'pakistan' | 'chile' | 'bolivia' | 'vietnam' | 'indonesia' | 'other';
  maturity: Maturity;
  /**
   * Whether this option can be applied to a project at all.
   *
   * Separate from `maturity`, which grades how well a thing that IS implemented has been
   * validated. Availability answers the prior question: is it implemented and sourced?
   * `UNAVAILABLE_SOURCE` and `UNSUPPORTED` options are retained in the catalogue as
   * reserved metadata — the architecture, clause map and adapter seam stay in place — but
   * they are filtered out of normal selectors and refused by `applyRoleBinding`.
   *
   * Defaults to `AVAILABLE` when omitted so the catalogue stays terse.
   */
  availability?: EditionAvailability;
  /** True when this option needs role-specific settings before it can be applied. */
  requiresConfig: boolean;
  /** i18n key for a one-line explanation of what it does or why it is unavailable. */
  noteKey?: string;
  /**
   * Bindable, and openly declared as producing nothing certifiable.
   *
   * ── The problem this solves ──────────────────────────────────────
   *
   * A project built in structural steel could not SAY so. The `steel` role existed and
   * offered CIRSOC 301, but binding it produced
   * `regulations.problem.unsupportedAdapter` at severity `error` — the same treatment as
   * naming an adapter that does not exist. So the honest choice for a steel project was to
   * leave the role unset, which records nothing, or to bind it and carry a permanent red
   * mark that says the project is misconfigured when it is not.
   *
   * An experimental binding is neither of those. It states which code the engineer intends
   * to work to, it travels onto reports and drawings like any other stamp, and it changes
   * NOTHING about what the app will produce: `roleUsable` still returns false, so no
   * result, no drawing and no certificate can come out of it. The only thing it buys is the
   * ability to record an intention truthfully — and a WARNING rather than an error, because
   * a stack that names an experimental code is not broken, it is incomplete in a way its
   * owner has been told about.
   *
   * Never set this on an option that could be mistaken for production-ready. It is the
   * declaration that the opposite is true.
   */
  experimental?: true;
  /**
   * The tools that implement the option, for a design role: the reinforcement or steel sheets, the member design
   * desk. A concrete option the desk does not implement leaves `concreteDesignCode()` null, so the desk gates
   * instead of designing to another code under this one's name.
   */
  tools?: { sheets?: true; memberDesign?: true };
}

/** True when binding this option means declaring an intention, not obtaining a result. */
export function optionIsExperimental(option: RoleOption): boolean {
  return option.experimental === true;
}

/** Availability of one option, with the catalogue's `AVAILABLE` default applied. */
export function availabilityOf(option: RoleOption): EditionAvailability {
  return option.availability ?? 'AVAILABLE';
}

/** True when this option may be bound to a project. */
export function optionIsAvailable(option: RoleOption): boolean {
  return isAvailable(availabilityOf(option));
}

function foreignLoadStatus(requiresConfig: boolean, benchmarked = false): Pick<RoleOption, 'maturity' | 'requiresConfig' | 'noteKey'> {
  return unifiedPlates()
    ? { maturity: benchmarked ? 'VALIDATED' : 'IMPLEMENTED_PROVISIONAL', requiresConfig }
    : { maturity: 'UNSUPPORTED', requiresConfig: false, noteKey: 'regulations.note.notImplemented' };
}

export const FOREIGN_LOAD_OPTIONS: readonly RoleOption[] = [
  {
    adapterId: 'en1991-1-3', role: 'snow', edition: 'EN 1991-1-3',
    nameKey: 'regulations.name.en1991_1_3', family: 'eurocode',
    ...foreignLoadStatus(true, true),
  },
  { adapterId: 'en1990-uk', role: 'basis', edition: 'BS EN 1990 + UK NA', nameKey: 'regulations.name.en1990Uk', family: 'eurocode', ...foreignLoadStatus(false) },
  { adapterId: 'en1991-1-1-uk', role: 'loads', edition: 'BS EN 1991-1-1 + UK NA', nameKey: 'regulations.name.en1991_1_1Uk', family: 'eurocode', ...foreignLoadStatus(true) },
  { adapterId: 'en1991-1-4-uk', role: 'wind', edition: 'BS EN 1991-1-4 + UK NA', nameKey: 'regulations.name.en1991_1_4Uk', family: 'eurocode', ...foreignLoadStatus(true) },
  { adapterId: 'en1991-1-3-uk', role: 'snow', edition: 'BS EN 1991-1-3 + UK NA', nameKey: 'regulations.name.en1991_1_3Uk', family: 'eurocode', ...foreignLoadStatus(true) },
  { adapterId: 'asce7-22-basis', role: 'basis', edition: 'ASCE/SEI 7-22', nameKey: 'regulations.name.asce7', family: 'aci-aisc', ...foreignLoadStatus(false, true) },
  { adapterId: 'asce7-22-loads', role: 'loads', edition: 'ASCE/SEI 7-22', nameKey: 'regulations.name.asce7', family: 'aci-aisc', ...foreignLoadStatus(true, true) },
  { adapterId: 'asce7-22-wind', role: 'wind', edition: 'ASCE/SEI 7-22', nameKey: 'regulations.name.asce7Wind', family: 'aci-aisc', ...foreignLoadStatus(true, true) },
  { adapterId: 'asce7-22-snow', role: 'snow', edition: 'ASCE/SEI 7-22', nameKey: 'regulations.name.asce7Snow', family: 'aci-aisc', ...foreignLoadStatus(true, true) },
  { adapterId: 'asce7-22-seismic', role: 'seismic', edition: 'ASCE/SEI 7-22', nameKey: 'regulations.name.asce7Seismic', family: 'aci-aisc', ...foreignLoadStatus(true, true) },
  { adapterId: 'ts500-2000-basis', role: 'basis', edition: 'TS 500:2000 + TBDY 2018', nameKey: 'regulations.name.trBasis', family: 'turkey', ...foreignLoadStatus(false) },
  { adapterId: 'ts498-1997-loads', role: 'loads', edition: 'TS 498:1997', nameKey: 'regulations.name.ts498', family: 'turkey', ...foreignLoadStatus(true) },
  { adapterId: 'ts498-1997-wind', role: 'wind', edition: 'TS 498:1997', nameKey: 'regulations.name.ts498Wind', family: 'turkey', ...foreignLoadStatus(true) },
  { adapterId: 'ts498-1997-snow', role: 'snow', edition: 'TS 498:1997', nameKey: 'regulations.name.ts498Snow', family: 'turkey', ...foreignLoadStatus(true) },
  { adapterId: 'tbdy2018', role: 'seismic', edition: 'TBDY 2018', nameKey: 'regulations.name.tbdy2018', family: 'turkey', ...foreignLoadStatus(true, true) },
  { adapterId: 'nec15-basis', role: 'basis', edition: 'NEC-15', nameKey: 'regulations.name.necCg', family: 'ecuador', ...foreignLoadStatus(false) },
  { adapterId: 'nec15-loads', role: 'loads', edition: 'NEC-15', nameKey: 'regulations.name.necCg', family: 'ecuador', ...foreignLoadStatus(true) },
  { adapterId: 'nec15-wind', role: 'wind', edition: 'NEC-15', nameKey: 'regulations.name.necCgWind', family: 'ecuador', ...foreignLoadStatus(true) },
  { adapterId: 'nec15-hail', role: 'snow', edition: 'NEC-15', nameKey: 'regulations.name.necCgHail', family: 'ecuador', ...foreignLoadStatus(true) },
  { adapterId: 'nec15-seismic', role: 'seismic', edition: 'NEC-15', nameKey: 'regulations.name.necDs', family: 'ecuador', ...foreignLoadStatus(true, true) },
  { adapterId: 'nbr8681-basis', role: 'basis', edition: '2003', nameKey: 'regulations.name.nbr8681', family: 'brazil', ...foreignLoadStatus(false) },
  { adapterId: 'nbr6120-loads', role: 'loads', edition: '2019', nameKey: 'regulations.name.nbr6120', family: 'brazil', ...foreignLoadStatus(true) },
  { adapterId: 'nbr6123-wind', role: 'wind', edition: '2023', nameKey: 'regulations.name.nbr6123', family: 'brazil', ...foreignLoadStatus(true) },
  { adapterId: 'ntc23-basis', role: 'basis', edition: '2023', nameKey: 'regulations.name.ntcCriterios', family: 'mexico', ...foreignLoadStatus(false) },
  { adapterId: 'ntc23-loads', role: 'loads', edition: '2023', nameKey: 'regulations.name.ntcCriterios', family: 'mexico', ...foreignLoadStatus(true) },
  { adapterId: 'ntc23-wind', role: 'wind', edition: '2023', nameKey: 'regulations.name.ntcViento', family: 'mexico', ...foreignLoadStatus(true) },
  { adapterId: 'ntc23-hail', role: 'snow', edition: '2023', nameKey: 'regulations.name.ntcHail', family: 'mexico', ...foreignLoadStatus(true) },
  { adapterId: 'ntc23-seismic', role: 'seismic', edition: '2023', nameKey: 'regulations.name.ntcSismo', family: 'mexico', ...foreignLoadStatus(true) },
  { adapterId: 'is456-basis', role: 'basis', edition: '2000', nameKey: 'regulations.name.is456', family: 'india', ...foreignLoadStatus(false) },
  { adapterId: 'is875-loads', role: 'loads', edition: '1987', nameKey: 'regulations.name.is875', family: 'india', ...foreignLoadStatus(true) },
  { adapterId: 'is875-3-wind', role: 'wind', edition: '2015', nameKey: 'regulations.name.is875Wind', family: 'india', ...foreignLoadStatus(true) },
  { adapterId: 'is1893-seismic', role: 'seismic', edition: '2016', nameKey: 'regulations.name.is1893', family: 'india', ...foreignLoadStatus(true) },
  { adapterId: 'nsr10-basis', role: 'basis', edition: '2010', nameKey: 'regulations.name.nsr10', family: 'colombia', ...foreignLoadStatus(false) },
  { adapterId: 'nsr10-loads', role: 'loads', edition: '2010', nameKey: 'regulations.name.nsr10', family: 'colombia', ...foreignLoadStatus(true) },
  { adapterId: 'nsr10-wind', role: 'wind', edition: '2010', nameKey: 'regulations.name.nsr10Wind', family: 'colombia', ...foreignLoadStatus(true) },
  { adapterId: 'nsr10-hail', role: 'snow', edition: '2010', nameKey: 'regulations.name.nsr10Hail', family: 'colombia', ...foreignLoadStatus(true) },
  { adapterId: 'nsr10-seismic', role: 'seismic', edition: '2010', nameKey: 'regulations.name.nsr10Seismic', family: 'colombia', ...foreignLoadStatus(true, true) },
  { adapterId: 'e060-basis', role: 'basis', edition: '2009', nameKey: 'regulations.name.e060', family: 'peru', ...foreignLoadStatus(false) },
  { adapterId: 'e020-loads', role: 'loads', edition: '2006', nameKey: 'regulations.name.e020', family: 'peru', ...foreignLoadStatus(true) },
  { adapterId: 'e020-wind', role: 'wind', edition: '2006', nameKey: 'regulations.name.e020Wind', family: 'peru', ...foreignLoadStatus(true) },
  { adapterId: 'e020-snow', role: 'snow', edition: '2006', nameKey: 'regulations.name.e020Snow', family: 'peru', ...foreignLoadStatus(true) },
  { adapterId: 'e030-seismic', role: 'seismic', edition: '2026', nameKey: 'regulations.name.e030', family: 'peru', ...foreignLoadStatus(true) },
  { adapterId: 'nbr15421-seismic', role: 'seismic', edition: '2023', nameKey: 'regulations.name.nbr15421', family: 'brazil', ...foreignLoadStatus(true) },
  { adapterId: 'bnbc2020-basis', role: 'basis', edition: '2020', nameKey: 'regulations.name.bnbc', family: 'bangladesh', ...foreignLoadStatus(false) },
  { adapterId: 'bnbc2020-loads', role: 'loads', edition: '2020', nameKey: 'regulations.name.bnbcLoads', family: 'bangladesh', ...foreignLoadStatus(true) },
  { adapterId: 'bnbc2020-wind', role: 'wind', edition: '2020', nameKey: 'regulations.name.bnbcWind', family: 'bangladesh', ...foreignLoadStatus(true) },
  { adapterId: 'bnbc2020-seismic', role: 'seismic', edition: '2020', nameKey: 'regulations.name.bnbcSeismic', family: 'bangladesh', ...foreignLoadStatus(true, true) },
  { adapterId: 'bcp2021-basis', role: 'basis', edition: '2021', nameKey: 'regulations.name.bcp', family: 'pakistan', ...foreignLoadStatus(false) },
  { adapterId: 'bcp2021-loads', role: 'loads', edition: '2021', nameKey: 'regulations.name.bcpLoads', family: 'pakistan', ...foreignLoadStatus(true) },
  { adapterId: 'bcp2021-wind', role: 'wind', edition: '2021', nameKey: 'regulations.name.bcpWind', family: 'pakistan', ...foreignLoadStatus(true) },
  { adapterId: 'bcp2021-seismic', role: 'seismic', edition: '2021', nameKey: 'regulations.name.bcpSeismic', family: 'pakistan', ...foreignLoadStatus(true, true) },
  { adapterId: 'nch3171-basis', role: 'basis', edition: '2017', nameKey: 'regulations.name.nch3171', family: 'chile', ...foreignLoadStatus(false) },
  { adapterId: 'nch1537-loads', role: 'loads', edition: '2009', nameKey: 'regulations.name.nch1537', family: 'chile', ...foreignLoadStatus(true) },
  { adapterId: 'nch432-wind', role: 'wind', edition: '2025', nameKey: 'regulations.name.nch432', family: 'chile', ...foreignLoadStatus(true) },
  { adapterId: 'nch431-snow', role: 'snow', edition: '2010', nameKey: 'regulations.name.nch431', family: 'chile', ...foreignLoadStatus(true) },
  { adapterId: 'nch433-seismic', role: 'seismic', edition: '2026', nameKey: 'regulations.name.nch433', family: 'chile', ...foreignLoadStatus(true) },
  { adapterId: 'nch2369-seismic', role: 'seismic', edition: '2025', nameKey: 'regulations.name.nch2369', family: 'chile', ...foreignLoadStatus(true) },
  { adapterId: 'nb1225002-basis', role: 'basis', edition: '1', nameKey: 'regulations.name.nb1225002', family: 'bolivia', ...foreignLoadStatus(false) },
  { adapterId: 'nb1225002-loads', role: 'loads', edition: '1', nameKey: 'regulations.name.nb1225002Loads', family: 'bolivia', ...foreignLoadStatus(true) },
  { adapterId: 'nb1225003-wind', role: 'wind', edition: '1', nameKey: 'regulations.name.nb1225003', family: 'bolivia', ...foreignLoadStatus(true) },
  { adapterId: 'nbds2023-seismic', role: 'seismic', edition: '2023', nameKey: 'regulations.name.nbds', family: 'bolivia', ...foreignLoadStatus(true) },
  { adapterId: 'tcvn2737-basis', role: 'basis', edition: '2023', nameKey: 'regulations.name.tcvn2737', family: 'vietnam', ...foreignLoadStatus(false) },
  { adapterId: 'tcvn2737-loads', role: 'loads', edition: '2023', nameKey: 'regulations.name.tcvn2737Loads', family: 'vietnam', ...foreignLoadStatus(true) },
  { adapterId: 'tcvn2737-wind', role: 'wind', edition: '2023', nameKey: 'regulations.name.tcvn2737Wind', family: 'vietnam', ...foreignLoadStatus(true) },
  { adapterId: 'tcvn9386-seismic', role: 'seismic', edition: '2025', nameKey: 'regulations.name.tcvn9386', family: 'vietnam', ...foreignLoadStatus(true) },
  { adapterId: 'sni1726-basis', role: 'basis', edition: '2019', nameKey: 'regulations.name.sni1726', family: 'indonesia', ...foreignLoadStatus(false) },
  { adapterId: 'sni1727-loads', role: 'loads', edition: '2020', nameKey: 'regulations.name.sni1727Loads', family: 'indonesia', ...foreignLoadStatus(true) },
  { adapterId: 'sni1727-wind', role: 'wind', edition: '2020', nameKey: 'regulations.name.sni1727Wind', family: 'indonesia', ...foreignLoadStatus(true) },
  { adapterId: 'sni1726-seismic', role: 'seismic', edition: '2019', nameKey: 'regulations.name.sni1726Seismic', family: 'indonesia', ...foreignLoadStatus(true, true) },
];

/**
 * The catalogue.
 *
 * Editions come from `REGULATIONS` where one exists, so the legal-status metadata stays
 * in one place. The rendered label always carries the edition — see `nameKey`.
 */
export const ROLE_CATALOG: readonly RoleOption[] = Object.freeze([
  // ── basis / combinations ──
  {
    adapterId: 'cirsoc101-2025-basis', role: 'basis', regulation: 'cirsoc-101',
    edition: '2025', nameKey: 'regulations.name.cirsoc101', family: 'cirsoc',
    maturity: 'VALIDATED', requiresConfig: false,
  },
  {
    // RESERVED, not selectable: the 2005 text is not supplied, and applying the 2025 rules
    // under a 2005 name is what this entry used to do. Same treatment as CIRSOC 201-2005.
    adapterId: 'cirsoc101-2005-basis', role: 'basis', regulation: 'cirsoc-101',
    edition: '2005', nameKey: 'regulations.name.cirsoc101', family: 'cirsoc',
    maturity: 'UNSUPPORTED', availability: 'UNAVAILABLE_SOURCE', requiresConfig: false,
    noteKey: 'regulations.note.editionTextNotSupplied',
  },
  {
    adapterId: 'en1990', role: 'basis', edition: 'EN 1990:2002',
    nameKey: 'regulations.name.en1990', family: 'eurocode',
    ...foreignLoadStatus(false, true),
  },
  // ── imposed / permanent loads ──
  {
    adapterId: 'cirsoc101-2025-loads', role: 'loads', regulation: 'cirsoc-101',
    edition: '2025', nameKey: 'regulations.name.cirsoc101', family: 'cirsoc',
    maturity: 'VALIDATED', requiresConfig: true,
  },
  {
    // RESERVED, not selectable: the 2005 text is not supplied, and applying the 2025 rules
    // under a 2005 name is what this entry used to do. Same treatment as CIRSOC 201-2005.
    adapterId: 'cirsoc101-2005-loads', role: 'loads', regulation: 'cirsoc-101',
    edition: '2005', nameKey: 'regulations.name.cirsoc101', family: 'cirsoc',
    maturity: 'UNSUPPORTED', availability: 'UNAVAILABLE_SOURCE', requiresConfig: false,
    noteKey: 'regulations.note.editionTextNotSupplied',
  },
  {
    adapterId: 'en1991-1-1', role: 'loads', edition: 'EN 1991-1-1',
    nameKey: 'regulations.name.en1991_1_1', family: 'eurocode',
    ...foreignLoadStatus(true, true),
  },
  // ── wind ──
  {
    adapterId: 'cirsoc102-2025', role: 'wind', regulation: 'cirsoc-102',
    edition: '2025', nameKey: 'regulations.name.cirsoc102', family: 'cirsoc',
    maturity: 'VALIDATED', requiresConfig: true,
  },
  {
    // RESERVED, not selectable: the 2005 text is not supplied, and applying the 2025 rules
    // under a 2005 name is what this entry used to do. Same treatment as CIRSOC 201-2005.
    adapterId: 'cirsoc102-2005', role: 'wind', regulation: 'cirsoc-102',
    edition: '2005', nameKey: 'regulations.name.cirsoc102', family: 'cirsoc',
    maturity: 'UNSUPPORTED', availability: 'UNAVAILABLE_SOURCE', requiresConfig: false,
    noteKey: 'regulations.note.editionTextNotSupplied',
  },
  {
    adapterId: 'en1991-1-4', role: 'wind', edition: 'EN 1991-1-4',
    nameKey: 'regulations.name.en1991_1_4', family: 'eurocode',
    ...foreignLoadStatus(true, true),
  },
  // ── snow ──
  {
    adapterId: 'cirsoc104-2005', role: 'snow', regulation: 'cirsoc-104',
    edition: '2005', nameKey: 'regulations.name.cirsoc104', family: 'cirsoc',
    maturity: 'VALIDATED', requiresConfig: true,
  },
  // ── seismic: selected through the ROLE, never a hardcoded tab ──
  {
    // The restraint actions T and their combinations, §2.3.4 of CIRSOC 101-2025.
    adapterId: 'cirsoc101-2025-thermal', role: 'thermal', regulation: 'cirsoc-101',
    edition: '2025', nameKey: 'regulations.name.cirsoc101Thermal', family: 'cirsoc',
    maturity: 'VALIDATED', requiresConfig: false,
  },
  {
    adapterId: 'inpres103-2018', role: 'seismic', regulation: 'inpres-cirsoc-103-i',
    edition: '2018', nameKey: 'regulations.name.inpres103', family: 'cirsoc',
    maturity: 'VALIDATED', requiresConfig: true,
    noteKey: 'regulations.note.seismicSuppliedEditions',
  },
  {
    adapterId: 'en1998-1', role: 'seismic', edition: 'EN 1998-1',
    nameKey: 'regulations.name.en1998_1', family: 'eurocode',
    ...foreignLoadStatus(true, true),
  },
  // ── the load families beside CIRSOC: Eurocode (recommended values), the UK National Annexes, ASCE 7, Türkiye ──
  ...(unifiedPlates() ? FOREIGN_LOAD_OPTIONS : []),
  // ── reinforced concrete: the two editions are now DISTINCT ──
  {
    adapterId: 'cirsoc', role: 'concrete', regulation: 'cirsoc-201',
    edition: '2025', nameKey: 'regulations.name.cirsoc201', family: 'cirsoc',
    maturity: 'VALIDATED', requiresConfig: false, tools: { sheets: true, memberDesign: true },
  },
  {
    // RESERVED, not selectable. The official CIRSOC 201-2005 text is not supplied with
    // this app, so its rules cannot be written; §9.7.6.2.2's 2005 counterpart in particular
    // governs every beam. The 2025 table is NOT applied under this label — see
    // `codes/cirsoc201/transverse-spacing.ts`. The entry is kept so the adapter seam, the
    // clause map and the edition-aware plumbing stay exercised and a future sourced 2005
    // adapter is a catalogue edit rather than a re-architecture.
    adapterId: 'cirsoc-2005', role: 'concrete', regulation: 'cirsoc-201',
    edition: '2005', nameKey: 'regulations.name.cirsoc201', family: 'cirsoc',
    maturity: 'UNSUPPORTED', availability: 'UNAVAILABLE_SOURCE', requiresConfig: false,
    noteKey: 'regulations.note.editionTextNotSupplied',
  },
  {
    adapterId: 'aci-aisc', role: 'concrete', edition: '2019',
    nameKey: 'regulations.name.aci318', family: 'aci-aisc',
    maturity: 'IMPLEMENTED_PROVISIONAL', requiresConfig: false, tools: { sheets: true },
  },
  {
    adapterId: 'eurocode', role: 'concrete', edition: '2004',
    nameKey: 'regulations.name.en1992_1_1', family: 'eurocode',
    maturity: 'IMPLEMENTED_PROVISIONAL', requiresConfig: false, tools: { sheets: true },
  },
  {
    adapterId: 'bs-en1992-1-1', role: 'concrete', edition: 'NA 2005',
    nameKey: 'regulations.name.en1992_1_1Uk', family: 'eurocode',
    maturity: 'IMPLEMENTED_PROVISIONAL', requiresConfig: false, tools: { sheets: true },
  },
  {
    adapterId: 'ce2021-concrete', role: 'concrete', edition: '2021',
    nameKey: 'regulations.name.ceConcrete', family: 'eurocode',
    maturity: 'IMPLEMENTED_PROVISIONAL', requiresConfig: false, tools: { sheets: true },
  },
  {
    adapterId: 'ntc2018-concrete', role: 'concrete', edition: '2018',
    nameKey: 'regulations.name.ntc2018Concrete', family: 'eurocode',
    maturity: 'IMPLEMENTED_PROVISIONAL', requiresConfig: false, tools: { sheets: true },
  },
  {
    adapterId: 'ts500-2000', role: 'concrete', edition: '2000',
    nameKey: 'regulations.name.ts500', family: 'turkey',
    maturity: 'IMPLEMENTED_PROVISIONAL', requiresConfig: false, tools: { sheets: true },
  },
  {
    adapterId: 'is456-2000', role: 'concrete', edition: '2000',
    nameKey: 'regulations.name.is456Concrete', family: 'india',
    maturity: 'VALIDATED', requiresConfig: false, tools: { sheets: true },
  },
  {
    adapterId: 'nbr6118-2023', role: 'concrete', edition: '2023',
    nameKey: 'regulations.name.nbr6118Concrete', family: 'brazil',
    maturity: 'IMPLEMENTED_PROVISIONAL', requiresConfig: false, tools: { sheets: true },
  },
  {
    adapterId: 'nsr10-c-2010', role: 'concrete', edition: '2010',
    nameKey: 'regulations.name.nsr10Concrete', family: 'colombia',
    maturity: 'IMPLEMENTED_PROVISIONAL', requiresConfig: false, tools: { sheets: true },
  },
  {
    adapterId: 'ds60-2011', role: 'concrete', edition: '2011',
    nameKey: 'regulations.name.ds60Concrete', family: 'chile',
    maturity: 'IMPLEMENTED_PROVISIONAL', requiresConfig: false, tools: { sheets: true },
  },
  {
    adapterId: 'e060-2009', role: 'concrete', edition: '2009',
    nameKey: 'regulations.name.e060Concrete', family: 'peru',
    maturity: 'IMPLEMENTED_PROVISIONAL', requiresConfig: false, tools: { sheets: true },
  },
  {
    adapterId: 'ntc-concreto-2023', role: 'concrete', edition: '2023',
    nameKey: 'regulations.name.ntcConcreto', family: 'mexico',
    maturity: 'IMPLEMENTED_PROVISIONAL', requiresConfig: false, tools: { sheets: true },
  },
  {
    adapterId: 'bnbc2020-concrete', role: 'concrete', edition: '2020',
    nameKey: 'regulations.name.bnbcConcrete', family: 'bangladesh',
    maturity: 'IMPLEMENTED_PROVISIONAL', requiresConfig: false, tools: { sheets: true },
  },
  {
    adapterId: 'sni2847-2019', role: 'concrete', edition: '2019',
    nameKey: 'regulations.name.sni2847', family: 'indonesia',
    maturity: 'IMPLEMENTED_PROVISIONAL', requiresConfig: false, tools: { sheets: true },
  },
  {
    adapterId: 'tcvn5574-2018', role: 'concrete', edition: '2018',
    nameKey: 'regulations.name.tcvn5574', family: 'vietnam',
    maturity: 'IMPLEMENTED_PROVISIONAL', requiresConfig: false, tools: { sheets: true },
  },
  // ── steel: CIRSOC 301 now EXISTS in the surface, honestly unsupported ──
  {
    // Bindable and EXPERIMENTAL, like every steel code: the steel sheets check to it as a module in testing, and
    // `roleUsable` refuses it, so nothing else in the app produces results under it.
    adapterId: 'cirsoc301-2018', role: 'steel', regulation: 'cirsoc-301',
    edition: '2018', nameKey: 'regulations.name.cirsoc301', family: 'cirsoc',
    maturity: 'UNSUPPORTED', requiresConfig: false, experimental: true, tools: { sheets: true },
    noteKey: 'regulations.note.steelSheetsTesting',
  },
  {
    adapterId: 'aisc360-22', role: 'steel', edition: '2022',
    nameKey: 'regulations.name.aisc360', family: 'aci-aisc',
    maturity: 'UNSUPPORTED', requiresConfig: false, experimental: true, tools: { sheets: true },
    noteKey: 'regulations.note.steelSheetsTesting',
  },
  {
    adapterId: 'nsr10-f2', role: 'steel', edition: '2010',
    nameKey: 'regulations.name.nsr10f', family: 'colombia',
    maturity: 'UNSUPPORTED', requiresConfig: false, experimental: true, tools: { sheets: true },
    noteKey: 'regulations.note.steelSheetsTesting',
  },
  {
    adapterId: 'nbr8800-2024', role: 'steel', edition: '2024',
    nameKey: 'regulations.name.nbr8800', family: 'brazil',
    maturity: 'UNSUPPORTED', requiresConfig: false, experimental: true, tools: { sheets: true },
    noteKey: 'regulations.note.steelSheetsTesting',
  },
  {
    adapterId: 'nbr8800-2008', role: 'steel', edition: '2008',
    nameKey: 'regulations.name.nbr8800', family: 'brazil',
    maturity: 'UNSUPPORTED', requiresConfig: false, experimental: true, tools: { sheets: true },
    noteKey: 'regulations.note.steelSheetsTesting',
  },
  {
    adapterId: 'e090-2006', role: 'steel', edition: '2006',
    nameKey: 'regulations.name.e090', family: 'peru',
    maturity: 'UNSUPPORTED', requiresConfig: false, experimental: true, tools: { sheets: true },
    noteKey: 'regulations.note.steelSheetsTesting',
  },
  {
    adapterId: 'nch427-2016', role: 'steel', edition: '2016',
    nameKey: 'regulations.name.nch427', family: 'chile',
    maturity: 'UNSUPPORTED', requiresConfig: false, experimental: true, tools: { sheets: true },
    noteKey: 'regulations.note.steelSheetsTesting',
  },
  {
    adapterId: 'ntc-acero-2023', role: 'steel', edition: '2023',
    nameKey: 'regulations.name.ntcAcero', family: 'mexico',
    maturity: 'UNSUPPORTED', requiresConfig: false, experimental: true, tools: { sheets: true },
    noteKey: 'regulations.note.steelSheetsTesting',
  },
  {
    adapterId: 'bnbc2020-steel', role: 'steel', edition: '2020',
    nameKey: 'regulations.name.bnbcSteel', family: 'bangladesh',
    maturity: 'UNSUPPORTED', requiresConfig: false, experimental: true, tools: { sheets: true },
    noteKey: 'regulations.note.steelSheetsTesting',
  },
  {
    adapterId: 'nec15-steel', role: 'steel', edition: '2015',
    nameKey: 'regulations.name.necAc', family: 'ecuador',
    maturity: 'UNSUPPORTED', requiresConfig: false, experimental: true, tools: { sheets: true },
    noteKey: 'regulations.note.steelSheetsTesting',
  },
  {
    adapterId: 'cythye-2018', role: 'steel', edition: '2018',
    nameKey: 'regulations.name.cythye', family: 'turkey',
    maturity: 'UNSUPPORTED', requiresConfig: false, experimental: true, tools: { sheets: true },
    noteKey: 'regulations.note.steelSheetsTesting',
  },
  {
    adapterId: 'sni1729-2020', role: 'steel', edition: '2020',
    nameKey: 'regulations.name.sni1729', family: 'indonesia',
    maturity: 'UNSUPPORTED', requiresConfig: false, experimental: true, tools: { sheets: true },
    noteKey: 'regulations.note.steelSheetsTesting',
  },
  {
    adapterId: 'is800-2007', role: 'steel', edition: '2007',
    nameKey: 'regulations.name.is800', family: 'india',
    maturity: 'UNSUPPORTED', requiresConfig: false, experimental: true, tools: { sheets: true },
    noteKey: 'regulations.note.steelSheetsTesting',
  },
  {
    adapterId: 'eurocode3', role: 'steel', edition: '2005',
    nameKey: 'regulations.name.en1993_1_1', family: 'eurocode',
    maturity: 'UNSUPPORTED', requiresConfig: false, experimental: true, tools: { sheets: true },
    noteKey: 'regulations.note.steelSheetsTesting',
  },
  {
    adapterId: 'ce2021-steel', role: 'steel', edition: '2021',
    nameKey: 'regulations.name.ceSteel', family: 'eurocode',
    maturity: 'UNSUPPORTED', requiresConfig: false, experimental: true, tools: { sheets: true },
    noteKey: 'regulations.note.steelSheetsTesting',
  },
  {
    adapterId: 'ntc2018-steel', role: 'steel', edition: '2018',
    nameKey: 'regulations.name.ntc2018Steel', family: 'eurocode',
    maturity: 'UNSUPPORTED', requiresConfig: false, experimental: true, tools: { sheets: true },
    noteKey: 'regulations.note.steelSheetsTesting',
  },
  // ── masonry / timber ──
  {
    adapterId: 'inpres103-iii-2018', role: 'masonry', edition: '2018',
    nameKey: 'regulations.name.inpres103iii', family: 'cirsoc',
    maturity: 'IMPLEMENTED_PROVISIONAL', requiresConfig: false,
  },
  {
    adapterId: 'cirsoc601-2016', role: 'timber', edition: '2016',
    nameKey: 'regulations.name.cirsoc601', family: 'cirsoc',
    maturity: 'IMPLEMENTED_PROVISIONAL', requiresConfig: false,
  },
  {
    adapterId: 'nbr7190-2022', role: 'timber', edition: '2022',
    nameKey: 'regulations.name.nbr7190', family: 'brazil',
    maturity: 'IMPLEMENTED_PROVISIONAL', requiresConfig: false,
  },
  {
    adapterId: 'masonry', role: 'masonry', edition: 'TMS 402-16',
    nameKey: 'regulations.name.tms402', family: 'other',
    maturity: 'UNSUPPORTED', requiresConfig: false,
    noteKey: 'regulations.note.notImplemented',
  },
  {
    adapterId: 'nds', role: 'timber', edition: 'NDS 2018',
    nameKey: 'regulations.name.nds', family: 'other',
    maturity: 'UNSUPPORTED', requiresConfig: false,
    noteKey: 'regulations.note.notImplemented',
  },
]);

/**
 * Options a user may actually choose for a role.
 *
 * Filtered to `AVAILABLE`. An edition whose official text is not supplied is not offered,
 * because offering it would mean either refusing at apply time (a dead control) or applying
 * some other edition's rules under its label (the defect this model exists to prevent).
 *
 * Generic by construction: nothing here names a regulation. Making a future CIRSOC 201-2005
 * selectable is a catalogue edit plus an adapter, with no change to this function or to any
 * UI that calls it.
 */
export function optionsForRole(role: RegulationRole): RoleOption[] {
  return ROLE_CATALOG.filter((o) => o.role === role && optionIsAvailable(o));
}

/**
 * Every catalogued option for a role, available or not.
 *
 * For surfaces whose job is to explain the catalogue rather than to drive a choice — the
 * regulations panel's "why can I not pick this?" list, and the tests that assert the
 * reserved metadata survived. Never use this to populate a control that applies a binding.
 */
export function allOptionsForRole(role: RegulationRole): RoleOption[] {
  return ROLE_CATALOG.filter((o) => o.role === role);
}

export function findOption(adapterId: string): RoleOption | undefined {
  return ROLE_CATALOG.find((o) => o.adapterId === adapterId) ?? FOREIGN_LOAD_OPTIONS.find((o) => o.adapterId === adapterId);
}

/**
 * Assert the catalogue has no duplicate display name inside a role.
 *
 * This is the invariant whose absence produced the shipped defect. It is checked at
 * module scope so a future duplicate fails at import rather than in a dropdown.
 */
function assertUniqueDisplayNames(): void {
  for (const role of REGULATION_ROLES) {
    // Identity is (name, edition), which is exactly what the rendered label shows. Two
    // options may share a nameKey — that is the CIRSOC 201 case — but never an edition
    // with it. A locale-level test renders the labels in every shipped language and
    // repeats this check on the actual strings.
    // Checked over the WHOLE catalogue, not just the available slice: a reserved option
    // that collides with a live one would start colliding the day it is switched on.
    const labels = allOptionsForRole(role).map((o) => `${o.nameKey}|${o.edition}`);
    const dup = labels.find((n, i) => labels.indexOf(n) !== i);
    if (dup !== undefined) {
      throw new Error(
        `Regulation catalogue: role "${role}" has two options that render identically ` +
        `(${dup}). A user cannot tell them apart.`,
      );
    }
  }
  const ids = ROLE_CATALOG.map((o) => o.adapterId);
  const dupId = ids.find((n, i) => ids.indexOf(n) !== i);
  if (dupId !== undefined) throw new Error(`Duplicate adapterId in catalogue: ${dupId}`);
}
assertUniqueDisplayNames();

/**
 * The `{ key, params }` a surface needs to render an option's label.
 *
 * Every consumer — the role selector, the load derivation, the report's basis block —
 * builds the label the same way, so "CIRSOC 201" can never appear without its edition.
 */
export function optionLabel(o: RoleOption): EngineMessage {
  return msg(o.nameKey, { edition: String(o.edition) });
}

/**
 * The label of whatever is bound to a role, or an explicit "not selected" message.
 *
 * Never returns an empty string: a blank where a regulation name belongs reads as a
 * rendering bug, and a report that silently omits the governing code is worse than one
 * that says it has none.
 */
export function bindingLabel(b: RoleBinding): EngineMessage {
  if (!b.adapterId || !b.nameKey) return msg('regulations.none');
  return msg(b.nameKey, { edition: b.edition });
}

// ─── Bindings ────────────────────────────────────────────────────

/** Lifecycle of a role's configuration relative to what the results were produced with. */
export type BindingState =
  /** Applied and consistent with the current downstream results. */
  | 'applied'
  /** Chosen but not yet applied; downstream results still reflect the previous binding. */
  | 'pending'
  /** Applied, but something downstream has since invalidated what it produced. */
  | 'stale'
  /** No adapter bound to this role. */
  | 'unset';

export interface RoleBinding {
  role: RegulationRole;
  /** Null when unset. */
  adapterId: string | null;
  /**
   * i18n key of the regulation name, copied at bind time so a stored project stays
   * readable even if the catalogue later drops the adapter. Render with `edition`.
   */
  nameKey: string;
  edition: string;
  maturity: Maturity;
  /** Free text: province, municipality, or "national public works". */
  jurisdiction: string;
  /** How the regulation comes to apply here. */
  adoption: 'national' | 'adopted' | 'voluntary' | 'unstated';
  /** Role-specific settings, opaque to this module. */
  settings: Record<string, unknown>;
  /** False while required settings are missing. */
  configComplete: boolean;
  state: BindingState;
  /** The regulationConfigRevision at which this binding was applied. */
  appliedAtRevision: number | null;
  /** Clause references this binding contributed, for provenance. */
  refs: ClauseRef[];
}

export function unsetBinding(role: RegulationRole): RoleBinding {
  return {
    role, adapterId: null, nameKey: '', edition: '',
    maturity: 'UNSUPPORTED', jurisdiction: '', adoption: 'unstated',
    settings: {}, configComplete: false, state: 'unset',
    appliedAtRevision: null, refs: [],
  };
}

export function bindRole(
  role: RegulationRole, adapterId: string,
  over: Partial<Pick<RoleBinding, 'jurisdiction' | 'adoption' | 'settings'>> = {},
): RoleBinding {
  const opt = findOption(adapterId);
  if (!opt || opt.role !== role) {
    throw new Error(`Adapter "${adapterId}" is not an option for role "${role}".`);
  }
  // An unavailable edition may be named and explained. It may never be BOUND. Throwing
  // rather than warning is deliberate: every path that reaches here is either a UI control
  // (which is fed from `optionsForRole` and therefore cannot offer one) or a loader (which
  // must decide what to do instead). A silent bind would put an inapplicable edition on the
  // project and let it reach a certificate.
  if (!optionIsAvailable(opt)) {
    throw new Error(
      `Adapter "${adapterId}" is ${availabilityOf(opt)} and cannot be bound to a project. ` +
      `Its rules are not implemented for this edition and no other edition's rules are ` +
      `substituted for it.`,
    );
  }
  return {
    role, adapterId,
    nameKey: opt.nameKey, edition: String(opt.edition), maturity: opt.maturity,
    jurisdiction: over.jurisdiction ?? '', adoption: over.adoption ?? 'unstated',
    settings: over.settings ?? {},
    configComplete: !opt.requiresConfig,
    state: 'pending',
    appliedAtRevision: null,
    refs: [],
  };
}

export type ProjectRegulations = Record<RegulationRole, RoleBinding>;

/**
 * The roles a stored project states, with the ones added since it was saved (the thermal role)
 * filled in as a new project has them. Every reader of a stored stack goes through here.
 */
export function withAllRoles(reg: Partial<ProjectRegulations> | undefined): ProjectRegulations {
  const fresh = defaultRegulations();
  const out = {} as ProjectRegulations;
  for (const role of REGULATION_ROLES) out[role] = reg?.[role] ?? fresh[role];
  return out;
}

/** A new project: concrete and the load roles bound to the editions in force. */
export function defaultRegulations(): ProjectRegulations {
  const out = {} as ProjectRegulations;
  for (const role of REGULATION_ROLES) out[role] = unsetBinding(role);
  const seed: Array<[RegulationRole, string]> = [
    ['basis', 'cirsoc101-2025-basis'],
    ['loads', 'cirsoc101-2025-loads'],
    ['wind', 'cirsoc102-2025'],
    ['snow', 'cirsoc104-2005'],
    ['thermal', 'cirsoc101-2025-thermal'],
    ['concrete', 'cirsoc'],
  ];
  for (const [role, id] of seed) {
    out[role] = { ...bindRole(role, id), state: 'applied', appliedAtRevision: 0 };
  }
  return out;
}

// ─── Compatibility ───────────────────────────────────────────────

export type ProblemSeverity = 'error' | 'warning';

export interface StackProblem {
  severity: ProblemSeverity;
  roles: RegulationRole[];
  /** i18n key. */
  key: string;
  params?: Record<string, MessageParam>;
}

export interface StackValidation {
  ok: boolean;
  problems: StackProblem[];
}

/**
 * Validate a stack.
 *
 * Mixed families are PERMITTED where technically defensible — CIRSOC loads with Eurocode
 * concrete is a real thing an engineer may do deliberately — but two cases are refused:
 *
 *  * an UNSUPPORTED adapter cannot be applied, because there is no implementation behind
 *    it and applying it would produce nothing while looking like a choice;
 *  * `basis` and `loads` from different families is an ERROR, because the combination
 *    factors and the load magnitudes are calibrated together. CIRSOC 101 combinations
 *    applied to EN 1991 characteristic values is not a conservative approximation, it is
 *    a different reliability level.
 *
 * A material role from a different family than `basis` is a WARNING: the partial-factor
 * philosophies differ and the engineer must own that decision, but it is a decision they
 * are allowed to make.
 */
export function validateStack(reg: ProjectRegulations): StackValidation {
  const problems: StackProblem[] = [];
  const unstated: StackProblem[] = [];

  for (const role of REGULATION_ROLES) {
    const b = reg[role];
    if (!b.adapterId) continue;
    const opt = findOption(b.adapterId);
    if (!opt) {
      problems.push({ severity: 'error', roles: [role], key: 'regulations.problem.unknownAdapter',
        params: { adapter: b.adapterId } });
      continue;
    }
    if (opt.maturity === 'UNSUPPORTED') {
      // An experimental binding is a declared intention, not a misconfiguration. It still
      // produces nothing — `roleUsable` refuses it below — so the stack stays valid and the
      // user is warned rather than blocked. Every other unsupported adapter is still an
      // error, because binding it means asking for a result that cannot arrive.
      problems.push(optionIsExperimental(opt)
        ? {
            severity: 'warning', roles: [role], key: 'regulations.problem.experimentalAdapter',
            params: { name: msg(opt.nameKey, { edition: String(opt.edition) }) },
          }
        : {
            severity: 'error', roles: [role], key: 'regulations.problem.unsupportedAdapter',
            params: { name: msg(opt.nameKey, { edition: String(opt.edition) }) },
          });
    }
    if (!b.configComplete) {
      problems.push({ severity: 'warning', roles: [role], key: 'regulations.problem.configIncomplete',
        params: { name: msg(opt.nameKey, { edition: String(opt.edition) }) } });
    }
    if (b.adoption === 'unstated' && opt.maturity !== 'UNSUPPORTED') {
      unstated.push({ severity: 'warning', roles: [role], key: 'regulations.problem.adoptionUnstated',
        params: { name: msg(opt.nameKey, { edition: String(opt.edition) }) } });
    }
  }
  if (unstated.length > 1) {
    problems.push({ severity: 'warning', roles: unstated.flatMap((p) => p.roles), key: 'regulations.problem.adoptionUnstatedAll',
      params: { n: unstated.length } });
  } else problems.push(...unstated);

  const fam = (r: RegulationRole) => {
    const id = reg[r].adapterId;
    return id ? findOption(id)?.family : undefined;
  };

  const basisFam = fam('basis');
  const loadsFam = fam('loads');
  if (basisFam && loadsFam && basisFam !== loadsFam) {
    problems.push({
      severity: 'error', roles: ['basis', 'loads'],
      key: 'regulations.problem.basisLoadsFamilyMismatch',
      params: { basis: bindingLabel(reg.basis), loads: bindingLabel(reg.loads) },
    });
  }
  // The actions of one family combine by its own rules: a wind, snow, seismic or thermal code of
  // another family than the basis would be combined with factors it was not calibrated for.
  for (const role of ['wind', 'snow', 'seismic', 'thermal'] as const) {
    const f = fam(role);
    if (basisFam && f && f !== basisFam) {
      problems.push({
        severity: 'error', roles: ['basis', role],
        key: 'regulations.problem.loadFamilyMismatch',
        params: { action: bindingLabel(reg[role]), basis: bindingLabel(reg.basis) },
      });
    }
  }

  for (const role of DESIGN_ONLY_ROLES) {
    const f = fam(role);
    if (basisFam && f && f !== basisFam) {
      problems.push({
        severity: 'warning', roles: ['basis', role],
        key: 'regulations.problem.materialFamilyDiffers',
        params: { material: bindingLabel(reg[role]), basis: bindingLabel(reg.basis) },
      });
    }
  }

  // A seismic binding without a basis is meaningless: the seismic case has to enter a
  // combination, and the combination rules live in `basis`.
  if (reg.seismic.adapterId && !reg.basis.adapterId) {
    problems.push({ severity: 'error', roles: ['seismic', 'basis'],
      key: 'regulations.problem.seismicNeedsBasis' });
  }

  return { ok: !problems.some((p) => p.severity === 'error'), problems };
}

/** True when this role can be used to produce results right now. */
export function roleUsable(reg: ProjectRegulations, role: RegulationRole): boolean {
  const b = reg[role];
  if (!b.adapterId) return false;
  const opt = findOption(b.adapterId);
  if (!opt || opt.maturity === 'UNSUPPORTED') return false;
  return b.configComplete;
}

/** Roles whose bindings are pending, i.e. chosen but not yet applied. */
export function pendingRoles(reg: ProjectRegulations): RegulationRole[] {
  return REGULATION_ROLES.filter((r) => reg[r].state === 'pending');
}

/** True when a pending change affects loads and therefore requires regeneration. */
export function pendingRequiresLoadRegeneration(reg: ProjectRegulations): boolean {
  return pendingRoles(reg).some(isLoadAffecting);
}

// ─── Provenance ──────────────────────────────────────────────────

export interface RegulationStamp {
  role: RegulationRole;
  /** Render at the boundary: `te(label)`. */
  label: EngineMessage;
  edition: string;
  jurisdiction: string;
  adoption: RoleBinding['adoption'];
  maturity: Maturity;
  state: BindingState;
  /** Legal instrument, when the regulation registry knows one. */
  inForce?: string;
  /**
   * The binding declares an intention and produces nothing certifiable.
   *
   * On the stamp rather than only in the panel, because the stamp is what reaches reports,
   * drawings and exports — and a document that names CIRSOC 301 without saying the app
   * computed nothing under it is a document that implies it did.
   */
  experimental?: boolean;
}

/** The stamp block every report, drawing and export carries. */
export function regulationStamps(reg: ProjectRegulations): RegulationStamp[] {
  const out: RegulationStamp[] = [];
  for (const role of REGULATION_ROLES) {
    const b = reg[role];
    if (!b.adapterId) continue;
    const opt = findOption(b.adapterId);
    const info = opt?.regulation
      ? findRegulation(opt.regulation, opt.edition as RegulationEdition)
      : undefined;
    out.push({
      role, label: bindingLabel(b), edition: b.edition,
      jurisdiction: b.jurisdiction, adoption: b.adoption,
      maturity: b.maturity, state: b.state,
      inForce: info?.inForce?.instrument,
      ...(opt && optionIsExperimental(opt) ? { experimental: true } : {}),
    });
  }
  return out;
}

// ─── Migration ───────────────────────────────────────────────────

export const REGULATIONS_SCHEMA_VERSION = 2;

export interface StoredRegulations {
  version: number;
  roles: ProjectRegulations;
  /**
   * Each code's settings, by adapter, kept when its role is bound to another: going back to a code
   * finds what was stated for it, and a code never inherits another's settings.
   */
  settingsByCode?: Record<string, Record<string, unknown>>;
  /** What each pending role was bound to, for Cancel. In the project, so another tab's cancel cannot take it. */
  displaced?: Partial<ProjectRegulations>;
}


/** Withdrawn editions that only ever applied a later edition's rules, and that edition. */
const WITHDRAWN_SUCCESSOR: Readonly<Record<string, string>> = {
  'cirsoc101-2005-basis': 'cirsoc101-2025-basis',
  'cirsoc101-2005-loads': 'cirsoc101-2025-loads',
  'cirsoc102-2005': 'cirsoc102-2025',
};

/**
 * Migrate from any earlier persisted shape.
 *
 * v1 was the CIRSOC-specific `{ concreteEdition, loadEdition, windEdition, jurisdiction,
 * concrete }`. Its editions map onto role bindings; its `concrete.maxAggregateSizeMm` does
 * NOT come along — that value now belongs to the concrete material, and
 * `migrateAggregateOutOfRegulations` hands it to the caller to place there.
 */
export interface RegulationsMigration {
  stored: StoredRegulations;
  /** Aggregate size rescued from a v1 payload, for the material store to adopt. */
  rescuedAggregateMm: number | null;
  notices: Array<{ key: string; params?: Record<string, MessageParam> }>;
}

export function migrateRegulations(raw: unknown): RegulationsMigration {
  const notices: RegulationsMigration['notices'] = [];

  if (raw === null || raw === undefined || typeof raw !== 'object') {
    return {
      stored: { version: REGULATIONS_SCHEMA_VERSION, roles: defaultRegulations() },
      rescuedAggregateMm: null, notices,
    };
  }

  const src = raw as Record<string, unknown>;

  // Already role-shaped?
  if (typeof src.version === 'number' && src.roles && typeof src.roles === 'object') {
    const roles = defaultRegulations();
    const stored = src.roles as Record<string, unknown>;
    for (const role of REGULATION_ROLES) {
      const b = stored[role] as Partial<RoleBinding> | undefined;
      if (!b || typeof b !== 'object') continue;
      const opt = b.adapterId ? findOption(b.adapterId) : undefined;
      if (!opt) { roles[role] = unsetBinding(role); continue; }
      // A stored project may name an edition that has since been withdrawn from production.
      // CIRSOC 201-2005 had rules of its own: it is unset rather than carried, and the user is
      // told, because the alternative is a project that silently cannot be designed with no
      // explanation. CIRSOC 101/102-2005 never had: those entries applied the 2025 rules
      // under a 2005 name, so the project moves to 2025 — the rules it was already given —
      // and is told. Unsetting them left a wind role nobody could use, and Auto-generate
      // refused wind. The v1 path below does the same.
      let bound = opt;
      if (!optionIsAvailable(opt)) {
        notices.push({
          key: 'regulations.migration.editionWithdrawn',
          params: { role, edition: String(opt.edition) },
        });
        const successor = WITHDRAWN_SUCCESSOR[opt.adapterId];
        const next = successor ? findOption(successor) : undefined;
        if (!next || !optionIsAvailable(next)) { roles[role] = unsetBinding(role); continue; }
        bound = next;
      }
      roles[role] = {
        ...bindRole(role, bound.adapterId, {
          jurisdiction: typeof b.jurisdiction === 'string' ? b.jurisdiction : '',
          adoption: isAdoption(b.adoption) ? b.adoption : 'unstated',
          settings: (b.settings && typeof b.settings === 'object') ? b.settings as Record<string, unknown> : {},
        }),
        configComplete: b.configComplete === true || !bound.requiresConfig,
        state: isState(b.state) ? b.state : 'applied',
        appliedAtRevision: typeof b.appliedAtRevision === 'number' ? b.appliedAtRevision : b.appliedAtRevision === null ? null : 0,
      };
    }
    // Each code's settings come along: every restore (open, undo, autosave) goes through here,
    // and dropping them lost what was stated for a code the moment its role was bound elsewhere.
    const settingsByCode = storedSettingsByCode(src.settingsByCode);
    const displaced = storedDisplaced(src.displaced);
    return { stored: { version: REGULATIONS_SCHEMA_VERSION, roles, ...(settingsByCode ? { settingsByCode } : {}), ...(displaced ? { displaced } : {}) }, rescuedAggregateMm: null, notices };
  }

  // v1 CIRSOC-specific shape.
  const roles = defaultRegulations();
  const edition = (v: unknown): RegulationEdition =>
    v === '2005' || v === '2018' || v === '2024' || v === '2025' ? v : '2025';
  const jur = (src.jurisdiction as { name?: string; basis?: string } | undefined) ?? {};
  const common = {
    jurisdiction: typeof jur.name === 'string' ? jur.name : '',
    adoption: isAdoption(jur.basis) ? jur.basis : 'unstated' as RoleBinding['adoption'],
  };

  const concreteEd = edition(src.concreteEdition);
  const loadEd = edition(src.loadEdition);
  const windEd = edition(src.windEdition);

  // The v1 shape could record concreteEdition '2005'. That edition is no longer available
  // for production design, so the project is bound to the edition in force and TOLD, rather
  // than bound to something inapplicable or silently left unset. No migration workflow is
  // offered: stored 2005 results were produced by rules the app no longer applies, so
  // re-running the design is the only honest outcome.
  if (concreteEd === '2005') {
    notices.push({
      key: 'regulations.migration.editionWithdrawn',
      params: { role: 'concrete', edition: '2005' },
    });
  }
  roles.concrete = {
    ...bindRole('concrete', 'cirsoc', common),
    state: 'applied', appliedAtRevision: 0,
  };
  // Same for the 2005 load and wind editions: their texts are not supplied either, so the
  // project goes to the edition in force, and is told.
  if (loadEd === '2005') {
    notices.push({ key: 'regulations.migration.editionWithdrawn', params: { role: 'loads', edition: '2005' } });
  }
  if (windEd === '2005') {
    notices.push({ key: 'regulations.migration.editionWithdrawn', params: { role: 'wind', edition: '2005' } });
  }
  roles.basis = { ...bindRole('basis', 'cirsoc101-2025-basis', common), state: 'applied', appliedAtRevision: 0 };
  roles.loads = { ...bindRole('loads', 'cirsoc101-2025-loads', common), state: 'applied', appliedAtRevision: 0 };
  roles.wind = { ...bindRole('wind', 'cirsoc102-2025', common), state: 'applied', appliedAtRevision: 0 };

  const conc = src.concrete as { maxAggregateSizeMm?: unknown } | undefined;
  const rescued = typeof conc?.maxAggregateSizeMm === 'number' ? conc.maxAggregateSizeMm : null;

  notices.push({ key: 'regulations.migration.fromEditionSettings' });
  if (rescued !== null) {
    notices.push({ key: 'regulations.migration.aggregateMoved', params: { mm: rescued } });
  }

  return { stored: { version: REGULATIONS_SCHEMA_VERSION, roles }, rescuedAggregateMm: rescued, notices };
}

function storedDisplaced(v: unknown): Partial<ProjectRegulations> | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const { roles } = migrateRegulations({ version: REGULATIONS_SCHEMA_VERSION, roles: v }).stored;
  const kept = REGULATION_ROLES.filter((r) => (v as Record<string, unknown>)[r]);
  return kept.length ? Object.fromEntries(kept.map((r) => [r, roles[r]])) : undefined;
}

/** A stored `settingsByCode`, keeping only adapters whose settings are an object; none: undefined. */
function storedSettingsByCode(v: unknown): StoredRegulations['settingsByCode'] {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const out: Record<string, Record<string, unknown>> = {};
  for (const [adapter, s] of Object.entries(v as Record<string, unknown>)) {
    if (s && typeof s === 'object' && !Array.isArray(s)) out[adapter] = { ...(s as Record<string, unknown>) };
  }
  return Object.keys(out).length ? out : undefined;
}

function isAdoption(v: unknown): v is RoleBinding['adoption'] {
  return v === 'national' || v === 'adopted' || v === 'voluntary' || v === 'unstated';
}
function isState(v: unknown): v is BindingState {
  return v === 'applied' || v === 'pending' || v === 'stale' || v === 'unset';
}
