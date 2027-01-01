/** Every text that names an axis is read in the user's axes, or says something else with that letter. */
import { describe, expect, it } from 'vitest';
import { isStepSentence, readsInProjectAxes, statesPlaces } from '../../i18n/text-axes';
import { builtFrom, english, SOURCES, TEXTS, usesOf } from './helpers/texts';
import { NAME_KEY } from './helpers/name-keys';
import { dictFor, t, tAt, tp } from '../../i18n/store.svelte';
import { axesStore } from '../axes.svelte';
import { axisTextShown, planeLettersShown, relabelAxes, relabelComponents, supportNameShown } from '../user-names';
import { allChoices } from '../frame';

const AXIS = /(?<!\p{Script=Latin})[XYZ](?!\p{Script=Latin})|(?<!\p{Script=Latin})(?:F|R|M|V|u|d|θ|δ|r|q|T)_?[xyz](?!\p{Script=Latin})|(?<!\p{Script=Latin})(?:XY|XZ|YZ)(?!\p{Script=Latin})/gu;
const named = (text: string) => [...text.replace(/\{\w+\}/g, '·').matchAll(AXIS)].map((m) => m[0]);
const central = (key: string) => readsInProjectAxes(key) || isStepSentence(key);

/** What reads the letter of a text at its call site, on the same line. */
const CONVERTER = /planeLettersShown|axisTextShown|relabelAxes|relabelComponents|planNamesIn|signedNamesIn|axisNamesIn|verticalNameIn|gravityNameIn|supportNameShown|userAxisText|ilText|planeName|shownDof|columnHelpIn|axisLettersIn|axisTokensIn|modelDof|slideText|signedAxisText|planPairOf|planeIn|pasteAxes|twoD\.|upLabel|signedModelName|gravityFactorIn/;

/** Texts a table or a map hands over: where they are read, and what converts them there. */
const HANDED_OVER: Array<[RegExp, string, RegExp]> = [
  [/^toolbar\.planeModal\.(xy|xz|yz)$/, 'components/SwitchTo2DDialog.svelte', /relabelAxes\(t\(p\.descKey\)\)/],
  [/^toolbar\.planeModal\.(xy|xz|yz)$/, 'components/Toolbar.svelte', /relabelAxes\(desc\)/],
  [/^proExport\.view(Front|Side)$/, 'components/pro/ProReportDialog.svelte', /relabelAxes\(t\(v\.key\)\)/],
  [/^proExport\.view(Front|Side)$/, 'components/pro/export/ProDxfExportDialog.svelte', /viewName = \(key: string\) => relabelAxes\(t\(key\)\)/],
  [/^proExport\.view(Front|Side)$/, 'components/pro/export/ProViewExportDialog.svelte', /relabelAxes\(t\(v\.key\)\)/],
  [/^float\.nodePlane(XY|XZ|YZ)$/, 'components/floating-tools/ToolNodeOptions.svelte', /relabelAxes\(t\(p\.tip\)\)/],
  [/^(float\.(ilHorizontalTip|ryVertical|rxHoriz|mySupport|mzSupport|rzVertical)|course\.influence\.q\.u[xz])$/, 'components/advanced/InfluencePanel.svelte', /relabelAxes\(t\(d\.tip\)\)[\s\S]*|ilText\(qq\.id, t\(qq\.labelKey\)\)/],
  [/^(float\.(ilHorizontalTip|ryVertical|rxHoriz|mySupport|mzSupport|rzVertical)|course\.influence\.q\.u[xz])$/, 'components/FloatingTools.svelte', /ilText\(q\.id, t\(q\.labelKey\)\)/],
  [/^course\.influence\.name\./, 'components/advanced/InfluencePanel.svelte', /ilText\(q, t\(`course\.influence\.name/],
  [/^(table|pro)\.roller[XYZ]+$/, 'components/whatif/WhatIfSupports.svelte', /supportNameShown\(o\.v, t\(o\.k\), is3D\)/],
  [/^selEntity\.supRoller[XYZ]+$/, 'components/floating-tools/SelectedEntityPanel.svelte', /supportNameShown|relabelAxes/],
  [/^selEntity\.supRoller[XYZ]+$/, 'lib/ai/assumptions.ts', /supportNameShown\(type, t\(SUPPORT_NAME\[type\]\), true\)/],
  [/^(selEntity\.supRoller[XYZ]+|excel\.roller[XY])$/, 'lib/export/excel.ts', /supportNameShown\(sup\.type, supType, false\)/],
  [/^edu\.support\.guided[XZ]$/, 'lib/engine/kinematic-report.ts', /supportNameShown|planeLettersShown|relabelAxes/],
  [/^kin\.slideDir[XZ]$/, 'lib/engine/kinematic-report.ts', /sj\.axis === 'global' \? relabelAxes\(dirText\)/],
  [/^kin\.dof3d[UR][xyz]$/, 'lib/engine/kinematic-report.ts', /DOF_LABEL_KEY\[shownDof\(ud\.dof\)\]/],
  [/^editor\.rel(Hinge)?Slide[XZ]$/, 'components/EndConditionSelect.svelte', /axis === 'global' \? relabelAxes\(t\(END_KIND_LABEL\[k\]\)\)/],
  [/^dsm\.mode2dBanner/, 'components/dsm/StepWizard.svelte', /relabelComponents\(is3D/],
  [/^despiece\.basisGlobal/, 'components/DespieceOptions.svelte', /relabelAxes|relabelComponents|axisTextShown/],
  [/^direct\.dir\.[+-][XYZ]$/, 'components/pro/ProDirectAnalysis.svelte', /signedAxisText\(t\(`direct\.dir\./],
  [/^pieces\.dir\./, 'components/pro/pieces/PiecePanel.svelte', /signedModelName\(\.\.\.DIR_AXIS/],
  [/^grid\.dir\.[xy]$/, 'components/pro/building/StoreyAxes.svelte', /planNamesIn\(t\(`grid\.dir/],
  [/^writeLoad\.sketch\.variesZ$/, 'components/pro/loads/LoadSketch.svelte', /replace\(\/\\bZ\\b\/, s\.va\.axis\)/],
  [/^xls\.col\./, 'lib/excel-import/template.ts', /columnHelpIn/],
  [/^svc\.model3dZCoords$/, 'lib/engine/solver-service.ts', /planeSigns\(axesStore\.frame\)\.n/],
];
/** The letter is something else. */
const NOT_THE_AXES: Array<[string, RegExp]> = [
  ["a member's or a section's own axes", /^(results\.(shear|moment|torsion)|help\.diagram|viewport3d\.(shear|moment|torsion)|dsm\.step9\.|calcReport\.(shear|moment|torsion)|stress\.|excel\.maxV|excel\.maxM|field\.i[yz]|prop\.(hinge|localAxisY|autoDetectLocalY)|solver\.localYParallel|design\.orient\.weakAxis|list\.col\.|ribbon\.|config\.(axisConventionHelp|tip\.axisConvention)|demo\.basics\dd\.resultsDesc|fm\.(x\.cut|s1\.barsNote3d)|shell\.comp\.|shellFaces\.note|defl\.note|xls\.col\.I[yz]|wb\.conv\.(localAxes|memberForces|shells)|admin\.metrics\.v\.diagram|ex\.3d-torsion-beam|course\.(influence\.doc\.sign\.[MV]|plastic\.doc\.signs)|steps\.(deformation\.signs\.beam|cuts\.intro\.signs)|file\.loadedNoAxisConvention|loads\.frameHelp|conn\.gap\.|section\.axes\.|steel\.props|otherCodes\.skip\.zedPrincipal|axes\.diagNote)/],
  ["a code's symbols: Fy, My, rx, Kz, qz, the storey force Fx", /^(c301|a360|ec3|nbr88|ic103iv|s100|steelSheet|steel|fx\.note|sel\.tubeLoads|otherCodes\.coverage|autoLoad\.windProfile|wind\.(other|cladding)|rcSheets\.(pm|foundation\.needsHint)|loads\.\w+\.(wind\.(hint|country\.hint|derivation)|ui\.windPreview|seismic\.derivation\.(storey|baseShear)))/],
  ['the seismic or snow zone factor Z', /^loads\.(nec|is|pe|bd|ec)\.(seismic\.(preview|siteHint|derivation\.(spectrum|town|zone|shear|minimum|ev))|snow\.ukSk|ui\.snowZone)$/],
  ['X bracing, a Z or a C section, a Y pylon', /^(ai\.exBrace|generator\.(webPattern|arrangement|structure|option|assume)|ex\.(pro-|offshore)|library\.variant|cat\.missingFamily|section\.sheet\.coldFormed|landing\.show|steel\.coldFormed)/],
  ['an unknown X, an amplitude X, a point X, dx', /^(course\.(statics\.|plastic\.kin|dynamics\.sdof\.(harm|engine))|fm\.s\d|steps\.(m\.|continuous|deformation\.segments)|defl)/],
  ['what is typed or read in the axes chosen', /^(pro\.(formatHint|mpcPlaceholder|eccentricHint|offsetGlobal|pasteHintNodes)|writeLoad\.inclinedPreview|config\.tip\.showAxes|wb\.conv\.displacements|table\.(rotation|translation)[XYZ]|buildEdit\.pickHint|float\.supportRestrain[TR][xyz])$/],
  ["the axes panel's own words, and the statement of the model's axes the report and the workbook carry", /^(axes\.|report\.solverCoordsNote$|wb\.conv\.axes$)/],
  ["another program's axes, or the classroom's own", /^(interop\.|edu\.|exam\.)/],
  ['shown by no screen', /^(pro\.(dir[XZ]|offset[XYZ])|autoLoad\.seismic[XZ])$/],
  ['a word or a key', /^(account\.|cloud\.|admin\.)/],
];

describe('texts that name an axis', () => {
  it('reads the dictionaries and the sources', () => {
    expect(TEXTS.size).toBeGreaterThan(25_000);
    expect(SOURCES.length).toBeGreaterThan(1500);
    expect(english('steps.cuts.reac.unknownsCaption')).toContain('Z up');
  });

  it('a text naming an axis is converted by its key, by its call site, or says why its letter is no axis', () => {
    const open: string[] = [];
    for (const key of TEXTS.keys()) {
      const text = english(key);
      if (!named(text).length || central(key) || NAME_KEY.test(key)) continue;
      if (NOT_THE_AXES.some(([, re]) => re.test(key)) || HANDED_OVER.some(([re]) => re.test(key))) continue;
      const uses = usesOf(key);
      if (!uses.length && !builtFrom(key).length) continue;
      if (uses.length && uses.every((u) => CONVERTER.test(u.line))) continue;
      if (/^float\.load(Force|Moment)|^toolbar\.planeModal\.modelAnyway$/.test(key)) continue;
      open.push(`${key} | ${text.slice(0, 90)} | ${[...uses.filter((u) => !CONVERTER.test(u.line)).map((u) => u.file.split('/').at(-1)), ...builtFrom(key)].slice(0, 3).join(' ')}`);
    }
    expect(open).toEqual([]);
  });

  it('each table that hands texts over converts them where it reads them', () => {
    const missing = HANDED_OVER.filter(([re, file, how]) => {
      const src = SOURCES.find(([f]) => f === file)?.[1];
      return !src || !how.test(src) || ![...TEXTS.keys()].some((k) => re.test(k));
    }).map(([re, file]) => `${re} ${file}`);
    expect(missing).toEqual([]);
  });

  it('no text is converted twice', () => {
    const twice: string[] = [];
    for (const key of TEXTS.keys()) {
      if (!central(key) || !named(english(key)).length) continue;
      for (const u of usesOf(key)) if (new RegExp(`(relabelAxes|relabelComponents|planNamesIn|axisTextShown|planeLettersShown|signedAxisText|gravityFactorIn)\\(tp?\\(['"\`]${key.replaceAll('.', '\\.')}`).test(u.line)) twice.push(`${key} ${u.file}`);
    }
    expect(twice).toEqual([]);
  });

  it('names the same axes in every language', () => {
    const wrong: string[] = [];
    const set = (s: string) => [...new Set((s.replace(/\{\w+\}/g, '·').match(/(?<!\p{Script=Latin})[XYZ](?!\p{Script=Latin})/gu) ?? []))].sort().join('');
    for (const [key, by] of TEXTS) {
      if (!central(key)) continue;
      const en = set(by.get('en') ?? '');
      for (const [lang, text] of by) if (set(text) !== en && !(lang === 'zh' && key === 'loads.tr.seismic.systemY')) wrong.push(`${lang} ${key}: ${set(text) || '-'} / ${en || '-'} | ${text.slice(0, 90)}`);
    }
    expect(wrong).toEqual([]);
  });

  it('a text that writes an axis small says a place of the model, or something else', () => {
    const SMALL = /(?<![\p{L}\p{N}_'′/^])[xyz](?= ?=|, ?[xyz](?!\p{L})| and [xyz](?!\p{L}))|\b(?:at|along|about|in) [xyz](?!\p{L})/u;
    const OTHER: Array<[string, RegExp]> = [
      ["a member's, a section's or a shell's own axes, or a distance along the member", /^(course\.(influence|plastic)|steps|drawn|detailing|results|ribbon|adv\.winkler|shear\.values|frameEd|stress|shellF|shell|wb\.conv|behaviour|spec\.members|writeLoad|design\.orient|rcSheets\.cut|pro\.deflChordStep|prop|pieces|sheetDraw)/],
      ["a symbol of a code: the height z, the exponent x", /^(loads\.|a360|c301|ec3)/],
      ['the axes the CAD file states for itself', /^footing\.cad\./],
      ["the classroom's own", /^edu\./],
      ['a name in the axes of the model until it is shown (loadNameIn), typed-and-shown.test.ts', /^autoLoad\.crane/],
      ['read by no screen', /^pro\.polygonVertices$/],
      ['converted where it is read', /^(fm\.x3\.reaction|slabEd\.tools\.outlineShort|arch\.ui\.points)/],
    ];
    const left = [...TEXTS.keys()].filter((k) => !/^(landing|research|blog|admin|legal|ex)\./.test(k) && SMALL.test(english(k).replace(/\{\w+\}/g, '·')) && !central(k) && !statesPlaces(k) && !OTHER.some(([, r]) => r.test(k)));
    expect(left.map((k) => `${k}: ${english(k).slice(0, 120)}`)).toEqual([]);
  });
});

describe('a text asked for', () => {
  it('known wrong result: with no key, as a badge that closes does, is empty and not an error, in the 48 axes', () => {
    for (const choice of allChoices()) {
      axesStore.choice = choice;
      for (const say of [(k: never) => t(k), (k: never) => tAt(k, 'es'), (k: never) => tp(k)]) for (const key of [undefined, null, 5]) expect(say(key as never)).toBe(key);
      for (const read of [relabelAxes, relabelComponents, planeLettersShown, (x: never) => axisTextShown(x, true), (x: never) => axisTextShown(x, false), (x: never) => supportNameShown('rollerX', x, false)]) expect(read(undefined as never)).toBeUndefined();
      expect(t('')).toBe('');
      expect(t('no.such.key')).toBe('no.such.key');
    }
    axesStore.reset();
  });

  it('with the default axes is the one of the dictionary, for every key', () => {
    axesStore.reset();
    for (const locale of ['en', 'es'] as const) for (const [key, text] of Object.entries(dictFor(locale))) if (tAt(key, locale) !== text) expect(`${locale} ${key}: ${tAt(key, locale)}`).toBe(text);
  });
});
