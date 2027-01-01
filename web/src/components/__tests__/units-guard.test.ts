// @vitest-environment node
/**
 * No new unit written by hand on a screen that reads in the project's units. A component says a
 * figure's unit with `unitQ`, `headed`, `lengthSaid`… (`store/display-units.svelte.ts`), or it is
 * listed below with the reason its unit stays put.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const LOCALES = fileURLToPath(new URL('../../lib/i18n/locales/', import.meta.url));

/** The published papers' pages, in the units of each paper. Apart from the list: a quoted path into it reads as an import to `research/tools/check_isolation.sh`. */
const PAPERS = 'research';

/** Whole folders and files whose figures are not the project's. */
const OWN_UNITS: Record<string, string> = {
  'tools/': 'the public calculators, each with its own unit choice',
  'landing/': 'marketing pages', 'register/': 'marketing pages',
  'edu/': 'exercises, stated in SI', 'fm/': 'the force method, worked by hand in SI', 'mohr/': 'a stress state typed in the unit the student picks', 'dsm/': 'the stiffness method, worked by hand in SI', 'advanced/dynamics/': 'the dynamics course, in SI',
  'pro/desk/': 'design editors: their codes write in SI', 'pro/rc-sheets/': 'design sheets, in their code\'s units', 'pro/masonry-sheets/': 'design sheets, in their code\'s units', 'pro/steel-sheets/': 'design sheets, in their code\'s units', 'pro/steel/': 'connection design, in its code\'s units',
  'pro/connections/': 'connection design, in its code\'s units', 'pro/ProConnectionsTab.svelte': 'connection design, in its code\'s units', 'pro/bridge/': 'bridge design, in its code\'s units', 'pro/spec/SpecPrestressed.svelte': 'prestressed girders, in their code\'s units',
  'CirsocFlexPanel.svelte': 'the CIRSOC flexure tables, in cm, kN and MPa', 'flex/': 'the CIRSOC flexure tables, in cm, kN and MPa',
  'pro/design/BatchEditDialog.svelte': 'reinforcement: spacings and covers', 'pro/design/ConflictInspector.svelte': 'reinforcement clearances', 'pro/design/DesignOptionsSections.svelte': 'grades and spacings of reinforcement',
  'pro/design/DetailingProblems.svelte': 'reinforcement clearances', 'pro/design/RcBarList.svelte': 'bar lengths', 'pro/design/RcBendingSchedule.svelte': 'bar lengths', 'pro/design/RebarEditorBeam.svelte': 'reinforcement areas', 'pro/design/RebarEditorColumn.svelte': 'reinforcement areas',
  'pro/design/RebarEditorShapedColumn.svelte': 'reinforcement areas', 'pro/design/RebarSchematics.svelte': 'reinforcement areas', 'pro/design/SelectionDetails.svelte': 'bar lengths', 'pro/design/BarEditPanel.svelte': 'bar positions',
  'pro/design/VerificationDetail.svelte': 'a check, in its code\'s units', 'pro/design/FootingMatPanel.svelte': 'a check, in its code\'s units', 'pro/design/FootingMatPhysicalPanel.svelte': 'reinforcement of a footing', 'pro/design/FoundationsPanel.svelte': 'bar diameters of a footing',
  'pro/design/TitleBlockEditor.svelte': 'the size of the paper', 'pro/design/SheetDisplayEditor.svelte': 'line weights on paper', 'pro/design/SheetEntriesEditor.svelte': 'what a drawing sheet prints, in metres like the drawing',
  'pro/ProDesignDataPanel.svelte': 'covers, spacings and grades of reinforcement', 'pro/RebarGradeOptions.svelte': 'the designation of a grade',
};
/** One line of a screen that otherwise reads in the project's units. */
const EXCEPTIONS: Array<[file: string, has: string, why: string]> = [
  ['ColourScaleLegend.svelte', "const QTY", 'maps the engine\'s unit to a magnitude'],
  ['MaterialPresetSelector.svelte', 'isSI ?', 'the plain SI branch of a formatter'], ['MaterialPresetSelector.svelte', 'if (isSI)', 'the plain SI branch of a formatter'],
  ['viewport/ShellContourLegend.svelte', 'meta.unit', 'maps the engine\'s unit to a magnitude'], ['pro/section/ProfileDimensioned.svelte', 'tf {mm(', 'the flange\'s symbol, not tonnes'], ['pro/ProEditPanel.svelte', "'tf', 'tw'", 'the flange\'s symbol, not tonnes'],
  ['advanced/SpectralCertificate.svelte', ".replace('kN', unitQ('force'))", 'the unit of the sentence, exchanged for the project\'s'],
  ['SectionShapeBuilder.svelte', 'displayUnit ===', 'the builder\'s own m/cm switch'],
  ['SectionShapeBuilder.svelte', '</button>', 'the builder\'s own m/cm switch'], ['pro/section/DrawnSectionEditor.svelte', '<option', 'the drawing\'s own unit'],
  ['pro/section/ProfileTableBrowser.svelte', '<span>mm</span>', 'the mill\'s catalogue'], ['pro/section/ProfileTableBrowser.svelte', 'const UNIT', 'the mill\'s catalogue'],
  ['pro/section/ProSectionModal.svelte', 'class="unit">mm', 'the gap between two profiles of the catalogue'], ['pro/ProSectionsTab.svelte', 'csvSections.help', 'the columns of a file'],
  ['pro/ProMaterialsTab.svelte', 'aggregate', 'aggregate size, a designation in mm'], ['pro/ProMaterialsTab.svelte', 'Aggregate', 'aggregate size, a designation in mm'], ['pro/ProMaterialsTab.svelte', 'spacingMargin', 'spacing of bars'],
  ['pro/dynamics/ProUserSpectra.svelte', '<span>m</span>', 'the ordinates\' own unit, typed beside g and m/s²'],
  ['pro/material/MaterialDataSheet.svelte', 'Pa: {', 'maps the sheet\'s unit to a magnitude'], ['pro/load-codes/', 'const STATED', 'maps the code\'s unit to a magnitude'], ['pro/generators/ProGeneratorsPanel.svelte', "kind ===", 'the name the model is saved with'],
  ['pro/load-codes/', 'unit="kN/m²"', 'the field turns it into the project\'s (`Asce7Field`, `ClNumber`, `VnNumber`)'], ['pro/load-codes/turkey/Ts498WindInput.svelte', 'loads.tr.wind.height', 'the rows of the code\'s table'],
  ['pro/load-codes/ecuador/NecHailInput.svelte', "=== 'm' ?", 'the plain SI label says «above sea level»'],
  ['DxfImportDialog.svelte', '<option', 'the drawing\'s own unit'],
];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === '__tests__' || (dir === ROOT && f === PAPERS) ? [] : files(p);
    return f.endsWith('.svelte') ? [p] : [];
  });
}
const U = '(?:kN·m\\/m|kN·m²?|kN\\/m²|kN\\/m³|kN\\/m|kN|MPa|kPa|kgf(?:\\/m²?)?|tf|m²|m³|m⁴|cm²|cm³|cm⁴|mm²)';
const WRITTEN = [
  new RegExp(`[}>)\\d] ?${U}(?![\\p{L}\\p{N}·/²³⁴])`, 'u'), new RegExp(`unit="${U}"`), /[}\d] ?(?:mm|cm|m)(?=[<`'"\s,;·)])/, /\[(?:mm|cm|m)\]</, />\s*(?:mm|cm|m)\s*</, new RegExp(`['"\`]${U}['"\`]`),
];
const markup = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1').replace(/<style[\s\S]*?<\/style>/g, '');
const HEADING = new RegExp(`[([](?:${U}|m|cm|mm)(?: [a-z][^)\\]]*)?[)\\]]`);
const headings = new Map<string, string>();
for (const f of [join(LOCALES, 'en.ts'), ...readdirSync(LOCALES).filter((d) => statSync(join(LOCALES, d)).isDirectory()).map((d) => join(LOCALES, d, 'en.ts'))]) {
  let text = '';
  try { text = readFileSync(f, 'utf8'); } catch { continue; }
  for (const m of text.matchAll(/^\s*['"]([\w.-]+)['"]:\s*(.+)$/gm)) if (HEADING.test(m[2]!)) headings.set(m[1]!, m[2]!);
}

/** What a component writes with a unit of its own: the line, cut short. */
export function unitsWritten(source: string): string[] {
  const out: string[] = [];
  for (const line of markup(source).split('\n')) {
    const said = line.trim();
    if (WRITTEN.some((r) => r.test(line))) { out.push(said); continue; }
    for (const m of line.matchAll(/(.{0,8})\bt\('([\w.-]+)'\)/g)) if (headings.has(m[2]!) && !m[1]!.endsWith('headed(')) { out.push(said); break; }
  }
  return out;
}

const all = files(ROOT).map((p) => ({ file: relative(ROOT, p), lines: unitsWritten(readFileSync(p, 'utf8')) }));
const owner = (file: string) => Object.keys(OWN_UNITS).find((d) => file === d || (d.endsWith('/') && file.startsWith(d)));

describe('units on the screens', () => {
  it('are the project\'s, or are listed with the reason they stay', () => {
    const odd = all.filter((f) => !owner(f.file)).flatMap((f) => f.lines
      .filter((l) => !EXCEPTIONS.some(([file, has]) => (file.endsWith('/') ? f.file.startsWith(file) : f.file === file) && l.includes(has)))
      .map((l) => `${f.file}: ${l.slice(0, 160)}`));
    expect(odd).toEqual([]);
  });

  it('keeps no exception that nothing uses any more', () => {
    const used = new Set(all.filter((f) => f.lines.length).map((f) => owner(f.file)));
    expect(Object.keys(OWN_UNITS).filter((d) => !used.has(d))).toEqual([]);
    expect(EXCEPTIONS.filter(([file, has]) => !all.some((f) => (file.endsWith('/') ? f.file.startsWith(file) : f.file === file) && f.lines.some((l) => l.includes(has)))).map((e) => e.slice(0, 2).join(': '))).toEqual([]);
  });

  it('would catch a unit written by hand, in each of the ways a screen writes one', () => {
    for (const line of ['<td>{fmt(q)} kN/m</td>', '<td>{x.toFixed(2)} m</td>', '<th>z [m]</th>', '<span>kN</span>', "<th>{t('pro.thickness')}</th>", '<Field unit="kN/m²" />', '`${v} MPa`', "const u = 'kN·m';"]) expect(unitsWritten(line), line).toHaveLength(1);
    for (const line of ['<td>{fmtQ(q, \'force\')} {unitQ(\'force\')}</td>', "<th>{headed(t('pro.thickness'), unitQ('length'))}</th>", '<!-- in kN -->', '// 5 kN/m', "{#each a.filter((m) => m.x) as m (m)}"]) expect(unitsWritten(line), line).toEqual([]);
  });
});
