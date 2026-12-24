import { COMPANY } from '../src/lib/blog/pages/legal-company';

export const ALLOWED_HEAD_STRINGS: ReadonlySet<string> = new Set([]);

export const ALLOWED_SEGMENTS: ReadonlySet<string> = new Set([
  COMPANY,
  'wRM = w0 + 16q/(π⁴κGt) Σ sin(mπ/2) sin(nπ/2) / [mn(m²/a² + n²/b²)]',
  // STAAD.Pro sample file names, quoted as the reader finds them in STAAD.Pro.
  'Analysis of a Frame Under Seismic Loads',
  'Steel Framed Warehouse Example',
  'Area Loads Example',
  'Cabled stayed Tower Example',
  // Program names, listed in one table cell on /integrations.
  'OpenSTAAD, CSI, Revit, Tekla, IDEA StatiCa',
  'RFEM, SCIA, FEM-Design, RISA-3D, Archicad, IDEA Checkbot',
]);

// Member forces drawn on a figure: a language that writes decimals with a point shows them exactly as English does.
// A changelog entry's safety advisories, a row of identifiers that no language translates.
export const ALLOWED_SEGMENT_PATTERNS: readonly RegExp[] = [/^(?:N\d+: -?\d+(?:\.\d+)? kN)+$/, /^SA-\d{4}-\d{3}(?: · SA-\d{4}-\d{3})*$/];
