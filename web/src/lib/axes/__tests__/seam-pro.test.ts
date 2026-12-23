import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(__dirname, '..', '..', '..');
const read = (p: string) => readFileSync(join(SRC, p), 'utf8');

const SEAM = [
  'components/pro/loads/ProWriteLoadCard.svelte', 'components/pro/loads/ProShellLoadForm.svelte', 'components/pro/loads/LoadSketch.svelte',
  'components/pro/loads/LoadTypeTable.svelte', 'components/pro/loads/LoadSelfWeightRules.svelte', 'components/pro/loads/LoadCaseTotals.svelte',
  'components/pro/loads/LoadTargetPicker.svelte', 'components/pro/loads/ProCaseDetails.svelte',
  'components/pro/ProLoadCases.svelte', 'components/pro/StaticsCheckPanel.svelte', 'components/pro/ProTransformPanel.svelte',
  'components/pro/ProConstraintsTab.svelte', 'components/pro/ProGridPanel.svelte', 'components/pro/ProDrawBar.svelte',
  'components/pro/ProAdvancedTab.svelte', 'components/pro/ProSpecialLoadsSection.svelte', 'components/pro/ProStoryDriftTable.svelte',
  'components/pro/SupportDofFields.svelte', 'components/pro/ProSupportsTab.svelte', 'components/pro/ProFloorLoadSection.svelte',
  'components/pro/ProAutoLoadsApplying.svelte', 'components/pro/ProAutoLoadsDialog.svelte', 'components/pro/ProWindCasesPanel.svelte',
  'components/pro/ProWindStructure.svelte', 'components/pro/ProDirectAnalysis.svelte', 'components/pro/ProMesher.svelte',
  'components/pro/ProEditPanel.svelte', 'components/pro/ProMovingLoadsPanel.svelte',
  'components/pro/building/UnderlayRow.svelte', 'components/pro/building/UnderlayConvertDialog.svelte', 
  'components/viewport/DraftingAids.svelte', 'components/viewport/PlanDrawBar.svelte', 'components/pro/generators/GeneratorOutput.svelte',
  'components/pro/dynamics/TimeHistoryPanel.svelte', 'components/pro/dynamics/GroundMotionRow.svelte', 'components/pro/nonlinear/PushoverView.svelte',
  'components/pro/spec/SpecSurfaces.svelte', 'components/pro/plates/PlateMeshSettings.svelte', 'components/pro/design/FootingMatPanel.svelte',
  'components/pro/design/FootingMatPhysicalPanel.svelte', 'components/pro/design/DesignFilterBar.svelte', 'components/property/MemberOffsetEditor.svelte',
  'lib/whatif/load-label.ts', 'components/whatif/WhatIfNodes.svelte', 'lib/model/constraint-labels.ts', 'lib/store/statics-rows.ts', 'lib/pro/support-types.ts',
];

describe('PRO screens that name global axes go through the display layer', () => {
  const FRAMED = /axes\/(display|axes\.svelte|typed-frame)'/;
  const WRAPPERS = ['lib/model/edit/length-point.ts'];
  for (const w of WRAPPERS) {
    it(`${w} reads the user frame for the screens that import it`, () => {
      expect(read(w)).toMatch(FRAMED);
    });
  }
  for (const f of SEAM) {
    it(`${f} reads the user frame`, () => {
      const source = read(f);
      const through = WRAPPERS.some((w) => source.includes(`/${w.replace(/\.ts$/, '')}'`));
      expect(through || FRAMED.test(source)).toBe(true);
    });
  }

  it('both plate mesh dialogs render the frame-aware orientation setting', () => {
    const dir = 'components/pro/plates/';
    for (const dialog of ['PublishedPlateMeshDialog', 'UnifiedPlateMeshDialog']) {
      expect(read(dir + 'PlateMeshDialog.svelte')).toContain('<' + dialog + ' {ids} {onclose}');
      expect(read(dir + dialog + '.svelte')).toContain('<PlateMeshSettings settings={preview.settings}');
    }
    expect(read(dir + 'PlateMeshSettings.svelte')).toContain("planNamesIn(t('plates.orientX'))");
  });

  it('none of them prints a fixed global axis or a raw global component', () => {
    const forbidden = [
      /<option value="[xy]">[XY]<\/option>/,
      /<span class="al-label">[XYZ]<\/span>/,
      /ΣF[xyz] \{F\(r\.applied/,
      /\{AXIS\[k\]\}/,
      /fmtQ\(r\.f[xyz], 'force'\)/,
      /'Fx', 'Fy', 'Fz'|tx: 'Fx'/,
      /label: t\('pro\.roller(XZ|XY|YZ)'\)/,
      /dir\.toUpperCase\(\)\}/,
    ];
    for (const f of [...SEAM, 'components/pro/ProSeismicMethod.svelte']) for (const re of forbidden) expect(read(f), `${f} ${re}`).not.toMatch(re);
  });

  it('the Add load card and the shell form hand the user frame to the builders', () => {
    expect(read('components/pro/loads/ProWriteLoadCard.svelte')).toMatch(/toModel: typedFrame/);
    expect(read('components/pro/loads/ProShellLoadForm.svelte')).toMatch(/typedFrame\.vec\)/);
  });
});
