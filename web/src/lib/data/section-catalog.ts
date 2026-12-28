/**
 * section-catalog.ts — how the profile catalogue is organised for picking.
 *
 * # The distinction this file exists to keep straight
 *
 * A **design code** (CIRSOC 301, Eurocode 3, AISC 360) does not define
 * profiles. It defines how you verify a member. The *dimensions* come from a
 * separate **dimensional standard** (DIN 1025-1, EN 10365, IRAM-IAS U 500-42,
 * ASTM A6). One design code references several dimensional standards, and one
 * dimensional standard is referenced by several design codes.
 *
 * Collapsing the two — labelling a family "CIRSOC" — is what makes a catalogue
 * impossible to extend later, because the day you add a second code you
 * discover the families were never owned by the first one. So families here
 * carry the dimensional standard their numbers actually came from, which is
 * checkable, and design codes are a separate index built on top.
 *
 * # What the standards below are, and what backs them
 *
 * Every dimensional standard named here was verified numerically, not asserted:
 * the canonical outline is built from it and integrated, and the result must
 * reproduce the published area and inertias. See
 * `engine/src/section/catalogue.rs` and the header of `steel-profiles.ts`.
 */

import { FAMILY_LIST, type ProfileFamily } from './steel-profiles';

export type SectionMaterial = 'hot-rolled-steel' | 'cold-formed-steel';
export type SectionSeries = 'i-beam' | 'channel' | 'angle' | 'tee' | 'hollow' | 'bar';

/** How faithfully the app can draw and analyse a family's real outline. */
export type GeometryFidelity =
  /** Exact outline: fillets, tapers and all, verified against published data. */
  | 'exact'
  /**
   * The outline is the right SHAPE, but it does not reproduce the published
   * area and inertias, because the source table is itself inconsistent: it
   * marks its dimensions "nominal" and derives the area from nominal mass.
   * The section is fully analysable; the deviation is measured per profile and
   * shown, never hidden.
   */
  | 'nominalDimensions'
  /** Properties are right; the outline is not available, so no detailed stress. */
  | 'propertiesOnly';

/** The bodies that publish the dimensional standards, in the order the picker lists them. */
export const STANDARDS_BODIES = ['IRAM-IAS', 'CEN', 'DIN', 'BSI', 'ASTM/AISC', 'ABNT', 'SA/SNZ', 'BIS', 'JISC', 'SAC', 'Pentaka', 'Ternium', 'Kubiec', 'IPAC', 'INEN', 'Cintac', 'BSTI', 'STAMEQ', 'Colmena', 'Aceros Arequipa', 'BPS'] as const;
export type StandardsBody = (typeof STANDARDS_BODIES)[number];

export interface FamilyClassification {
  family: ProfileFamily;
  /** The dimensional standard the numbers come from. Not a design code. */
  standard: string;
  /** Body that publishes that standard, for grouping in the picker. */
  standardsBody: StandardsBody;
  country: string;
  /** What the picker shows, when the family id alone would not tell two series apart. */
  label?: string;
  material: SectionMaterial;
  series: SectionSeries;
  fidelity: GeometryFidelity;
}

/**
 * The eight families currently shipped.
 *
 * `standard` used to read "Euronorm" for all eight, which was a placeholder.
 * These are the specific standards each family's dimensions and fillets were
 * validated against this cycle.
 */
export const FAMILY_CLASSIFICATION: Record<ProfileFamily, FamilyClassification> = {
  IPE: { family: 'IPE', standard: 'EN 10365', standardsBody: 'CEN', country: 'EU', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  HEA: { family: 'HEA', standard: 'EN 10365', standardsBody: 'CEN', country: 'EU', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  HEB: { family: 'HEB', standard: 'EN 10365', standardsBody: 'CEN', country: 'EU', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  HEM: { family: 'HEM', standard: 'EN 10365', standardsBody: 'CEN', country: 'EU', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  UKB: { family: 'UKB', standard: 'BS EN 10365', standardsBody: 'BSI', country: 'GB', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  UKC: { family: 'UKC', standard: 'BS EN 10365', standardsBody: 'BSI', country: 'GB', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  IPEA: { family: 'IPEA', standard: 'EN 10365', standardsBody: 'CEN', country: 'EU', label: 'IPE A', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  IPEAA: { family: 'IPEAA', standard: 'EN 10365', standardsBody: 'CEN', country: 'EU', label: 'IPE AA', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  IPEO: { family: 'IPEO', standard: 'EN 10365', standardsBody: 'CEN', country: 'EU', label: 'IPE O', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  IPEV: { family: 'IPEV', standard: 'EN 10365', standardsBody: 'CEN', country: 'EU', label: 'IPE V', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  HEAA: { family: 'HEAA', standard: 'EN 10365', standardsBody: 'CEN', country: 'EU', label: 'HE AA', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  HEC: { family: 'HEC', standard: 'EN 10365', standardsBody: 'CEN', country: 'EU', label: 'HE C', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  HE: { family: 'HE', standard: 'EN 10365', standardsBody: 'CEN', country: 'EU', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  HL: { family: 'HL', standard: 'EN 10365', standardsBody: 'CEN', country: 'EU', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  HD: { family: 'HD', standard: 'EN 10365', standardsBody: 'CEN', country: 'EU', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  HPE: { family: 'HPE', standard: 'EN 10365', standardsBody: 'CEN', country: 'EU', label: 'HP (EN)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  UBP: { family: 'UBP', standard: 'BS EN 10365', standardsBody: 'BSI', country: 'GB', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  AUUB: { family: 'AUUB', standard: 'AS/NZS 3679.1', standardsBody: 'SA/SNZ', country: 'AU', label: 'UB (AS)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  AUUC: { family: 'AUUC', standard: 'AS/NZS 3679.1', standardsBody: 'SA/SNZ', country: 'AU', label: 'UC (AS)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  AUTFB: { family: 'AUTFB', standard: 'AS/NZS 3679.1', standardsBody: 'SA/SNZ', country: 'AU', label: 'TFB (AS)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  AUWB: { family: 'AUWB', standard: 'AS/NZS 3679.2', standardsBody: 'SA/SNZ', country: 'AU', label: 'WB (AS)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  AUWC: { family: 'AUWC', standard: 'AS/NZS 3679.2', standardsBody: 'SA/SNZ', country: 'AU', label: 'WC (AS)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  ISMB: { family: 'ISMB', standard: 'IS 808', standardsBody: 'BIS', country: 'IN', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  ISJB: { family: 'ISJB', standard: 'IS 808', standardsBody: 'BIS', country: 'IN', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  ISLB: { family: 'ISLB', standard: 'IS 808', standardsBody: 'BIS', country: 'IN', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  ISWB: { family: 'ISWB', standard: 'IS 808', standardsBody: 'BIS', country: 'IN', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  ISSC: { family: 'ISSC', standard: 'IS 808', standardsBody: 'BIS', country: 'IN', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  ISHB: { family: 'ISHB', standard: 'IS 808', standardsBody: 'BIS', country: 'IN', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  NPB: { family: 'NPB', standard: 'IS 12778', standardsBody: 'BIS', country: 'IN', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  WPB: { family: 'WPB', standard: 'IS 12778', standardsBody: 'BIS', country: 'IN', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  PBP: { family: 'PBP', standard: 'IS 12778', standardsBody: 'BIS', country: 'IN', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  JISH: { family: 'JISH', standard: 'JIS G 3192', standardsBody: 'JISC', country: 'JP', label: 'H (JIS)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  JISI: { family: 'JISI', standard: 'JIS G 3192', standardsBody: 'JISC', country: 'JP', label: 'I (JIS)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  BRW: { family: 'BRW', standard: 'NBR 15980', standardsBody: 'ABNT', country: 'BR', label: 'W (NBR)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  BRHP: { family: 'BRHP', standard: 'NBR 15980', standardsBody: 'ABNT', country: 'BR', label: 'HP (NBR)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  BRCS: { family: 'BRCS', standard: 'NBR 5884', standardsBody: 'ABNT', country: 'BR', label: 'CS (NBR)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  BRCVS: { family: 'BRCVS', standard: 'NBR 5884', standardsBody: 'ABNT', country: 'BR', label: 'CVS (NBR)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  BRVS: { family: 'BRVS', standard: 'NBR 5884', standardsBody: 'ABNT', country: 'BR', label: 'VS (NBR)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  BRCE: { family: 'BRCE', standard: 'NBR 15279', standardsBody: 'ABNT', country: 'BR', label: 'CE (NBR)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  BRCVE: { family: 'BRCVE', standard: 'NBR 15279', standardsBody: 'ABNT', country: 'BR', label: 'CVE (NBR)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  BRVE: { family: 'BRVE', standard: 'NBR 15279', standardsBody: 'ABNT', country: 'BR', label: 'VE (NBR)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  BRU: { family: 'BRU', standard: 'NBR 6355', standardsBody: 'ABNT', country: 'BR', label: 'U (NBR 6355)', material: 'cold-formed-steel', series: 'channel', fidelity: 'exact' },
  BRUE: { family: 'BRUE', standard: 'NBR 6355', standardsBody: 'ABNT', country: 'BR', label: 'Ue (NBR 6355)', material: 'cold-formed-steel', series: 'channel', fidelity: 'exact' },
  BRCHS: { family: 'BRCHS', standard: 'ASTM A501', standardsBody: 'ABNT', country: 'BR', label: 'CHS (VMB)', material: 'hot-rolled-steel', series: 'hollow', fidelity: 'exact' },
  MXPC: { family: 'MXPC', standard: 'Ternium «Polín C»', standardsBody: 'Ternium', country: 'MX', label: 'Polín C (Ternium)', material: 'cold-formed-steel', series: 'channel', fidelity: 'exact' },
  ECC: { family: 'ECC', standard: 'Kubiec «Canales C»', standardsBody: 'Kubiec', country: 'EC', label: 'C (Kubiec)', material: 'cold-formed-steel', series: 'channel', fidelity: 'exact' },
  ECG: { family: 'ECG', standard: 'Kubiec «Correas G»', standardsBody: 'Kubiec', country: 'EC', label: 'G (Kubiec)', material: 'cold-formed-steel', series: 'channel', fidelity: 'exact' },
  ECGI: { family: 'ECGI', standard: 'NTE INEN 1623', standardsBody: 'IPAC', country: 'EC', label: 'G (IPAC)', material: 'cold-formed-steel', series: 'channel', fidelity: 'exact' },
  ECCHS: { family: 'ECCHS', standard: 'NTE INEN 2415', standardsBody: 'INEN', country: 'EC', label: 'CHS (INEN)', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  ECTUB: { family: 'ECTUB', standard: 'NTE INEN 2415', standardsBody: 'INEN', country: 'EC', label: 'RHS (INEN)', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  CLTUB: { family: 'CLTUB', standard: 'Cintac «Tubulares»', standardsBody: 'Cintac', country: 'CL', label: 'RHS (Cintac)', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  CLCHS: { family: 'CLCHS', standard: 'Cintac «Tubulares»', standardsBody: 'Cintac', country: 'CL', label: 'CHS (Cintac)', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  BDL: { family: 'BDL', standard: 'BDS ISO 657-1', standardsBody: 'BSTI', country: 'BD', label: 'L (BDS)', material: 'hot-rolled-steel', series: 'angle', fidelity: 'exact' },
  VNH: { family: 'VNH', standard: 'TCVN 7571-16', standardsBody: 'STAMEQ', country: 'VN', label: 'H (TCVN)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  COC: { family: 'COC', standard: 'NTC 5685', standardsBody: 'Colmena', country: 'CO', label: 'C (Colmena)', material: 'cold-formed-steel', series: 'channel', fidelity: 'exact' },
  COTUB: { family: 'COTUB', standard: 'NTC 4526', standardsBody: 'Colmena', country: 'CO', label: 'RHS (Colmena)', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  COCHS: { family: 'COCHS', standard: 'NTC 4526', standardsBody: 'Colmena', country: 'CO', label: 'CHS (Colmena)', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  PEL: { family: 'PEL', standard: 'Aceros Arequipa HT-103', standardsBody: 'Aceros Arequipa', country: 'PE', label: 'L (Arequipa)', material: 'hot-rolled-steel', series: 'angle', fidelity: 'exact' },
  PHL: { family: 'PHL', standard: 'PNS 657', standardsBody: 'BPS', country: 'PH', label: 'L (PNS)', material: 'hot-rolled-steel', series: 'angle', fidelity: 'exact' },
  AISCW: { family: 'AISCW', standard: 'ASTM A6', standardsBody: 'ASTM/AISC', country: 'US', label: 'W (AISC)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'nominalDimensions' },
  AISCHP: { family: 'AISCHP', standard: 'ASTM A6', standardsBody: 'ASTM/AISC', country: 'US', label: 'HP (AISC)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'nominalDimensions' },
  AISCM: { family: 'AISCM', standard: 'ASTM A6', standardsBody: 'ASTM/AISC', country: 'US', label: 'M (AISC)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'propertiesOnly' },
  AISCS: { family: 'AISCS', standard: 'ASTM A6', standardsBody: 'ASTM/AISC', country: 'US', label: 'S (AISC)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'propertiesOnly' },
  GBH: { family: 'GBH', standard: 'GB/T 11263', standardsBody: 'SAC', country: 'CN', label: 'H (GB)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  GBHK: { family: 'GBHK', standard: 'GB/T 11263', standardsBody: 'SAC', country: 'CN', label: 'HK (GB)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  GBI: { family: 'GBI', standard: 'GB/T 706', standardsBody: 'SAC', country: 'CN', label: 'I (GB)', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  W:   { family: 'W',   standard: 'IRAM-IAS U 500-215-6', standardsBody: 'IRAM-IAS', country: 'AR', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'nominalDimensions' },
  HP:  { family: 'HP',  standard: 'IRAM-IAS U 500-215-7', standardsBody: 'IRAM-IAS', country: 'AR', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'nominalDimensions' },
  M:   { family: 'M',   standard: 'IRAM-IAS U 500-215-8', standardsBody: 'IRAM-IAS', country: 'AR', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'nominalDimensions' },
  IPB:  { family: 'IPB',  standard: 'IRAM-IAS U 500-215-2', standardsBody: 'IRAM-IAS', country: 'AR', label: 'IPB', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  IPBL: { family: 'IPBL', standard: 'IRAM-IAS U 500-215-3', standardsBody: 'IRAM-IAS', country: 'AR', label: 'IPBl', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  IPBV: { family: 'IPBV', standard: 'IRAM-IAS U 500-215-4', standardsBody: 'IRAM-IAS', country: 'AR', label: 'IPBv', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  IPN: { family: 'IPN', standard: 'DIN 1025-1', standardsBody: 'DIN', country: 'DE', material: 'hot-rolled-steel', series: 'i-beam', fidelity: 'exact' },
  UKPFC: { family: 'UKPFC', standard: 'BS EN 10365', standardsBody: 'BSI', country: 'GB', material: 'hot-rolled-steel', series: 'channel', fidelity: 'exact' },
  UPN: { family: 'UPN', standard: 'DIN 1026-1', standardsBody: 'DIN', country: 'DE', material: 'hot-rolled-steel', series: 'channel', fidelity: 'exact' },
  UPE: { family: 'UPE', standard: 'EN 10365', standardsBody: 'CEN', country: 'EU', material: 'hot-rolled-steel', series: 'channel', fidelity: 'exact' },
  AUPFC: { family: 'AUPFC', standard: 'AS/NZS 3679.1', standardsBody: 'SA/SNZ', country: 'AU', label: 'PFC (AS)', material: 'hot-rolled-steel', series: 'channel', fidelity: 'exact' },
  ISMC: { family: 'ISMC', standard: 'IS 808', standardsBody: 'BIS', country: 'IN', material: 'hot-rolled-steel', series: 'channel', fidelity: 'exact' },
  ISJC: { family: 'ISJC', standard: 'IS 808', standardsBody: 'BIS', country: 'IN', material: 'hot-rolled-steel', series: 'channel', fidelity: 'exact' },
  ISLC: { family: 'ISLC', standard: 'IS 808', standardsBody: 'BIS', country: 'IN', material: 'hot-rolled-steel', series: 'channel', fidelity: 'exact' },
  ISMCP: { family: 'ISMCP', standard: 'IS 808', standardsBody: 'BIS', country: 'IN', material: 'hot-rolled-steel', series: 'channel', fidelity: 'exact' },
  JISC: { family: 'JISC', standard: 'JIS G 3192', standardsBody: 'JISC', country: 'JP', label: 'C (JIS)', material: 'hot-rolled-steel', series: 'channel', fidelity: 'exact' },
  AISCC: { family: 'AISCC', standard: 'ASTM A6', standardsBody: 'ASTM/AISC', country: 'US', label: 'C (AISC)', material: 'hot-rolled-steel', series: 'channel', fidelity: 'propertiesOnly' },
  AISCMC: { family: 'AISCMC', standard: 'ASTM A6', standardsBody: 'ASTM/AISC', country: 'US', label: 'MC (AISC)', material: 'hot-rolled-steel', series: 'channel', fidelity: 'propertiesOnly' },
  GBC: { family: 'GBC', standard: 'GB/T 706', standardsBody: 'SAC', country: 'CN', label: '[ (GB)', material: 'hot-rolled-steel', series: 'channel', fidelity: 'exact' },
  GBPC: { family: 'GBPC', standard: 'GB/T 706', standardsBody: 'SAC', country: 'CN', label: 'PC (GB)', material: 'hot-rolled-steel', series: 'channel', fidelity: 'exact' },
  IRAMPC: { family: 'IRAMPC', standard: 'IRAM-IAS U 500-206-3', standardsBody: 'IRAM-IAS', country: 'AR', label: 'PC (IRAM)', material: 'cold-formed-steel', series: 'channel', fidelity: 'exact' },
  IRAMPU: { family: 'IRAMPU', standard: 'IRAM-IAS U 500-206-2', standardsBody: 'IRAM-IAS', country: 'AR', label: 'PU (IRAM)', material: 'cold-formed-steel', series: 'channel', fidelity: 'exact' },
  PKC: { family: 'PKC', standard: 'Pentaka «Perfil C standard»', standardsBody: 'Pentaka', country: 'AR', label: 'C (Pentaka)', material: 'cold-formed-steel', series: 'channel', fidelity: 'exact' },
  C:   { family: 'C',   standard: 'IRAM-IAS U 500-509-4', standardsBody: 'IRAM-IAS', country: 'AR', material: 'hot-rolled-steel', series: 'channel', fidelity: 'nominalDimensions' },
  AISCWT: { family: 'AISCWT', standard: 'ASTM A6', standardsBody: 'ASTM/AISC', country: 'US', label: 'WT (AISC)', material: 'hot-rolled-steel', series: 'tee', fidelity: 'nominalDimensions' },
  AISCMT: { family: 'AISCMT', standard: 'ASTM A6', standardsBody: 'ASTM/AISC', country: 'US', label: 'MT (AISC)', material: 'hot-rolled-steel', series: 'tee', fidelity: 'propertiesOnly' },
  AISCST: { family: 'AISCST', standard: 'ASTM A6', standardsBody: 'ASTM/AISC', country: 'US', label: 'ST (AISC)', material: 'hot-rolled-steel', series: 'tee', fidelity: 'propertiesOnly' },
  T:   { family: 'T',   standard: 'IRAM-IAS U 500-561', standardsBody: 'IRAM-IAS', country: 'AR', material: 'hot-rolled-steel', series: 'tee', fidelity: 'exact' },
  MC:  { family: 'MC',  standard: 'IRAM-IAS U 500-509-4', standardsBody: 'IRAM-IAS', country: 'AR', material: 'hot-rolled-steel', series: 'channel', fidelity: 'propertiesOnly' },
  L:   { family: 'L',   standard: 'EN 10056-1', standardsBody: 'CEN', country: 'EU', material: 'hot-rolled-steel', series: 'angle', fidelity: 'exact' },
  AUEA: { family: 'AUEA', standard: 'AS/NZS 3679.1', standardsBody: 'SA/SNZ', country: 'AU', label: 'EA (AS)', material: 'hot-rolled-steel', series: 'angle', fidelity: 'exact' },
  AUUA: { family: 'AUUA', standard: 'AS/NZS 3679.1', standardsBody: 'SA/SNZ', country: 'AU', label: 'UA (AS)', material: 'hot-rolled-steel', series: 'angle', fidelity: 'exact' },
  ISA: { family: 'ISA', standard: 'IS 808', standardsBody: 'BIS', country: 'IN', material: 'hot-rolled-steel', series: 'angle', fidelity: 'exact' },
  AISCL: { family: 'AISCL', standard: 'ASTM A6', standardsBody: 'ASTM/AISC', country: 'US', label: 'L (AISC)', material: 'hot-rolled-steel', series: 'angle', fidelity: 'propertiesOnly' },
  GBL: { family: 'GBL', standard: 'GB/T 706', standardsBody: 'SAC', country: 'CN', label: '∠ (GB)', material: 'hot-rolled-steel', series: 'angle', fidelity: 'exact' },
  RD: { family: 'RD', standard: 'EN 10060', standardsBody: 'CEN', country: 'EU', label: 'Ø (EN 10060)', material: 'hot-rolled-steel', series: 'bar', fidelity: 'exact' },
  CHS: { family: 'CHS', standard: 'IRAM-IAS U 500-218', standardsBody: 'IRAM-IAS', country: 'AR', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  RHS: { family: 'RHS', standard: 'IRAM-IAS U 500-218', standardsBody: 'IRAM-IAS', country: 'AR', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  SHS: { family: 'SHS', standard: 'IRAM-IAS U 500-218', standardsBody: 'IRAM-IAS', country: 'AR', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  HFCHS: { family: 'HFCHS', standard: 'EN 10210-2', standardsBody: 'CEN', country: 'EU', label: 'CHS (HF)', material: 'hot-rolled-steel', series: 'hollow', fidelity: 'exact' },
  HFSHS: { family: 'HFSHS', standard: 'EN 10210-2', standardsBody: 'CEN', country: 'EU', label: 'SHS (HF)', material: 'hot-rolled-steel', series: 'hollow', fidelity: 'exact' },
  HFRHS: { family: 'HFRHS', standard: 'EN 10210-2', standardsBody: 'CEN', country: 'EU', label: 'RHS (HF)', material: 'hot-rolled-steel', series: 'hollow', fidelity: 'exact' },
  CFCHS: { family: 'CFCHS', standard: 'EN 10219-2', standardsBody: 'CEN', country: 'EU', label: 'CHS (CF)', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  CFSHS: { family: 'CFSHS', standard: 'EN 10219-2', standardsBody: 'CEN', country: 'EU', label: 'SHS (CF)', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  CFRHS: { family: 'CFRHS', standard: 'EN 10219-2', standardsBody: 'CEN', country: 'EU', label: 'RHS (CF)', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  AUCHS: { family: 'AUCHS', standard: 'AS/NZS 1163', standardsBody: 'SA/SNZ', country: 'AU', label: 'CHS (AS)', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  AUSHS: { family: 'AUSHS', standard: 'AS/NZS 1163', standardsBody: 'SA/SNZ', country: 'AU', label: 'SHS (AS)', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  AURHS: { family: 'AURHS', standard: 'AS/NZS 1163', standardsBody: 'SA/SNZ', country: 'AU', label: 'RHS (AS)', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  STKR: { family: 'STKR', standard: 'JIS G 3466', standardsBody: 'JISC', country: 'JP', label: 'STKR (JIS)', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  STK: { family: 'STK', standard: 'JIS G 3444', standardsBody: 'JISC', country: 'JP', label: 'STK (JIS)', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  ISSHS: { family: 'ISSHS', standard: 'IS 4923', standardsBody: 'BIS', country: 'IN', label: 'SHS (IS)', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  ISRHS: { family: 'ISRHS', standard: 'IS 4923', standardsBody: 'BIS', country: 'IN', label: 'RHS (IS)', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  ISCHS: { family: 'ISCHS', standard: 'IS 1161', standardsBody: 'BIS', country: 'IN', label: 'CHS (IS)', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  AISCHSS: { family: 'AISCHSS', standard: 'ASTM A500', standardsBody: 'ASTM/AISC', country: 'US', label: 'HSS (AISC)', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  AISCHSSR: { family: 'AISCHSSR', standard: 'ASTM A500', standardsBody: 'ASTM/AISC', country: 'US', label: 'HSS round (AISC)', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  AISCPIPE: { family: 'AISCPIPE', standard: 'ASTM A53', standardsBody: 'ASTM/AISC', country: 'US', label: 'Pipe (AISC)', material: 'hot-rolled-steel', series: 'hollow', fidelity: 'nominalDimensions' },
  GBSHS: { family: 'GBSHS', standard: 'GB/T 6728', standardsBody: 'SAC', country: 'CN', label: 'SHS (GB)', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  GBRHS: { family: 'GBRHS', standard: 'GB/T 6728', standardsBody: 'SAC', country: 'CN', label: 'RHS (GB)', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
  GBCHS: { family: 'GBCHS', standard: 'GB/T 6728', standardsBody: 'SAC', country: 'CN', label: 'CHS (GB)', material: 'cold-formed-steel', series: 'hollow', fidelity: 'exact' },
};

// ─── Design codes ──────────────────────────────────────────────────

export interface DesignCode {
  id: string;
  /** Short label for the picker. */
  label: string;
  region: string;
  /** Whose steels its sections arrive in, where the market has no grades of its own here. */
  gradeRegion?: string;
  /**
   * Families whose dimensional standard this code's practice actually uses.
   *
   * A family appears here only when the shipped dimensions are the ones that
   * code's practice specifies — never merely because the shape is plausible.
   */
  families: ProfileFamily[];
  /**
   * Families the code's practice uses that are NOT shipped yet, so the picker
   * can say what is missing instead of implying the list is complete.
   * Dictionary keys, like `note`: the picker shows them in the active language.
   */
  missingFamilies?: string[];
  note?: string;
}

/**
 * CIRSOC 301 is the Argentine steel design code. It adopts AISC's method and takes its profiles
 * from the IRAM-IAS series its own tables carry: IPN, IPB, IPBl, IPBv, IPE, W, HP, M, UPN, C, MC,
 * equal-leg angles, T and tubes, plus the cold-formed IRAM and Pentaka channels. Unequal-leg angles
 * and cold-formed Z are listed as missing rather than approximated by a family of similar shape.
 */
export const DESIGN_CODES: DesignCode[] = [
  {
    id: 'cirsoc-301',
    label: 'CIRSOC 301',
    region: 'AR',
    families: ['IPN', 'IPB', 'IPBL', 'IPBV', 'IPE', 'W', 'HP', 'M', 'UPN', 'C', 'MC', 'L', 'T', 'CHS', 'RHS', 'SHS', 'IRAMPC', 'IRAMPU', 'PKC', 'RD'],
    missingFamilies: ['cat.missingFamily.unequalAngles', 'cat.missingFamily.coldFormedZ'],
    note: 'cat.note.cirsoc',
  },
  {
    id: 'eurocode-3',
    label: 'Eurocode 3',
    region: 'EU',
    families: [
      'IPE', 'IPEA', 'IPEAA', 'IPEO', 'IPEV', 'HEA', 'HEB', 'HEAA', 'HEC', 'HEM', 'HE', 'HL', 'HD', 'HPE', 'UKB', 'UKC', 'UBP',
      'IPN', 'UPN', 'UPE', 'UKPFC', 'L', 'HFCHS', 'HFSHS', 'HFRHS', 'CFCHS', 'CFSHS', 'CFRHS',
    ],
  },
  /*
   * AISC was missing entirely, which is odd given that the W, HP, M, C and MC
   * series shipped here ARE the American ones — the catalogue carried the
   * shapes without naming the code they belong to, so a user working to AISC
   * had no filter and no confirmation that these were their sections.
   *
   * The dimensional standard is ASTM A6/A6M; NBR 15980 is equivalent to it, so
   * the same families serve Brazilian practice without duplicating a profile.
   */
  {
    id: 'aisc-360',
    label: 'AISC 360',
    region: 'US',
    families: ['AISCW', 'AISCHP', 'AISCM', 'AISCS', 'AISCC', 'AISCMC', 'AISCWT', 'AISCMT', 'AISCST', 'AISCL', 'AISCHSS', 'AISCHSSR', 'AISCPIPE'],
    note: 'cat.note.aisc',
  },
  {
    id: 'nbr-8800',
    label: 'NBR 8800',
    region: 'BR',
    families: ['BRW', 'BRHP', 'BRCS', 'BRCVS', 'BRVS', 'BRCE', 'BRCVE', 'BRVE', 'BRU', 'BRUE', 'BRCHS', 'W', 'HP', 'M', 'C', 'MC', 'L', 'CHS', 'RHS', 'SHS', 'CFRHS', 'CFSHS'],
    note: 'cat.note.nbr',
  },
  {
    id: 'as-4100',
    label: 'AS 4100',
    region: 'AU',
    families: ['AUUB', 'AUUC', 'AUTFB', 'AUWB', 'AUWC', 'AUPFC', 'AUEA', 'AUUA', 'AUCHS', 'AUSHS', 'AURHS'],
  },
  {
    id: 'is-800',
    label: 'IS 800',
    region: 'IN',
    families: ['ISMB', 'ISJB', 'ISLB', 'ISWB', 'ISSC', 'ISHB', 'NPB', 'WPB', 'PBP', 'ISMC', 'ISJC', 'ISLC', 'ISMCP', 'ISA', 'ISSHS', 'ISRHS', 'ISCHS'],
  },
  {
    id: 'aij-steel',
    label: 'AIJ',
    region: 'JP',
    families: ['JISH', 'JISI', 'JISC', 'STKR', 'STK'],
  },
  {
    id: 'gb-50017',
    label: 'GB 50017',
    region: 'CN',
    families: ['GBH', 'GBHK', 'GBI', 'GBC', 'GBPC', 'GBL', 'GBSHS', 'GBRHS', 'GBCHS'],
  },
  /*
   * Mexico, Ecuador and Chile design steel by AISC's method on ASTM A6 shapes and add their own mills' cold-formed
   * sections; Bangladesh takes AISC's too, with angles to BDS ISO 657-1. Vietnam's H series is TCVN 7571-16.
   */
  {
    id: 'ntc-acero', label: 'NTC-Acero', region: 'MX', gradeRegion: 'US',
    families: ['AISCW', 'AISCHP', 'AISCS', 'AISCC', 'AISCMC', 'AISCWT', 'AISCL', 'AISCHSS', 'AISCHSSR', 'AISCPIPE', 'MXPC'],
  },
  {
    id: 'nec-se-ac', label: 'NEC-SE-AC', region: 'EC', gradeRegion: 'US',
    families: ['AISCW', 'AISCHP', 'AISCS', 'AISCC', 'AISCMC', 'AISCWT', 'AISCL', 'AISCHSS', 'AISCHSSR', 'AISCPIPE', 'ECC', 'ECG', 'ECGI', 'ECTUB', 'ECCHS'],
  },
  {
    id: 'nch-427', label: 'NCh 427', region: 'CL', gradeRegion: 'US',
    families: ['AISCW', 'AISCHP', 'AISCS', 'AISCC', 'AISCMC', 'AISCWT', 'AISCL', 'AISCHSS', 'AISCHSSR', 'AISCPIPE', 'CLTUB', 'CLCHS'],
  },
  {
    id: 'bnbc-2020', label: 'BNBC 2020', region: 'BD', gradeRegion: 'US',
    families: ['AISCW', 'AISCHP', 'AISCS', 'AISCC', 'AISCMC', 'AISCWT', 'AISCL', 'AISCHSS', 'AISCHSSR', 'AISCPIPE', 'BDL'],
  },
  {
    id: 'tcvn-5575', label: 'TCVN 5575', region: 'VN', gradeRegion: 'JP',
    families: ['VNH', 'JISI', 'JISC'],
  },
  // Colombia also buys IPE and HEA (Acesco); the Philippines JIS and GB shapes (Regan); Bolivia Brazilian and Peruvian ones.
  {
    id: 'nsr-10', label: 'NSR-10', region: 'CO', gradeRegion: 'US',
    families: ['AISCW', 'AISCHP', 'AISCS', 'AISCC', 'AISCMC', 'AISCWT', 'AISCL', 'AISCHSS', 'AISCHSSR', 'AISCPIPE', 'IPE', 'HEA', 'COC', 'COTUB', 'COCHS'],
  },
  {
    id: 'e-090', label: 'E.090', region: 'PE', gradeRegion: 'US',
    families: ['AISCW', 'AISCHP', 'AISCS', 'AISCC', 'AISCMC', 'AISCWT', 'AISCL', 'AISCHSS', 'AISCHSSR', 'AISCPIPE', 'PEL'],
  },
  {
    id: 'nscp-2015', label: 'NSCP 2015', region: 'PH', gradeRegion: 'US',
    families: ['AISCW', 'AISCHP', 'AISCS', 'AISCC', 'AISCMC', 'AISCWT', 'AISCL', 'AISCHSS', 'AISCHSSR', 'AISCPIPE', 'JISH', 'JISC', 'GBH', 'GBHK', 'GBC', 'PHL'],
  },
  {
    id: 'aisc-360-bo', label: 'AISC 360 · Bolivia', region: 'BO', gradeRegion: 'US',
    families: ['AISCW', 'AISCHP', 'AISCS', 'AISCC', 'AISCMC', 'AISCWT', 'AISCL', 'AISCHSS', 'AISCHSSR', 'AISCPIPE', 'BRW', 'BRHP', 'PEL'],
  },
];

/**
 * Every family the app ships, in picker order: `FAMILY_LIST`'s, where IPN leads the I-series
 * because it is the section Argentine mills roll as standard and CIRSOC's tables are built around.
 */
export const ALL_FAMILIES: ProfileFamily[] = [...FAMILY_LIST];

/** Design code by id. */
export function designCode(id: string): DesignCode | undefined {
  return DESIGN_CODES.find((c) => c.id === id);
}

/**
 * Families to offer for a code, or all of them when no code is selected.
 *
 * An unknown id returns everything rather than nothing: a picker that silently
 * empties itself is worse than one that over-offers.
 */
export function familiesForCode(codeId: string | null): ProfileFamily[] {
  if (!codeId) return ALL_FAMILIES;
  const code = designCode(codeId);
  return code ? code.families : ALL_FAMILIES;
}

/** All families belonging to a material class (for grouped pickers). */
export function familiesByMaterial(material: SectionMaterial): ProfileFamily[] {
  return (Object.values(FAMILY_CLASSIFICATION) as FamilyClassification[])
    .filter((c) => c.material === material)
    .map((c) => c.family);
}

/** The name the picker shows for a family. */
export function familyLabel(family: ProfileFamily): string {
  return FAMILY_CLASSIFICATION[family]?.label ?? family;
}

/** Classification for a family, or undefined if not registered. */
export function classifyFamily(family: ProfileFamily): FamilyClassification | undefined {
  return FAMILY_CLASSIFICATION[family];
}

/** Families grouped by series, preserving picker order, for a set of families. */
export function groupBySeries(families: ProfileFamily[]): Array<{ series: SectionSeries; families: ProfileFamily[] }> {
  const order: SectionSeries[] = ['i-beam', 'channel', 'angle', 'tee', 'hollow', 'bar'];
  return order
    .map((series) => ({
      series,
      families: families.filter((f) => FAMILY_CLASSIFICATION[f]?.series === series),
    }))
    .filter((g) => g.families.length > 0);
}
