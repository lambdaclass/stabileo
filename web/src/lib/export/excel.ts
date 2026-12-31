import { resultComponents } from '../axes/result-components';
/**
 * Excel Export Module
 * Generates a professional structural analysis report in Excel format
 * Supports both 2D and 3D analysis modes
 *
 * Sheets:
 * 1. Resumen - Project summary with key results
 * 2. Elementos - All elements with properties and internal forces
 * 3. Nodos - Node coordinates and displacements
 * 4. Reacciones - Support reactions
 * 5. Materiales - Material properties
 * 6. Secciones - Section properties
 */

/*
 * xlsx is loaded on demand, not with the module.
 *
 * It is 875 KB of source and it was in the main chunk, which every landing
 * and blog page downloads — to render an article, in a browser that may never
 * open the editor at all. Nothing here runs until someone asks for a
 * spreadsheet, so nothing here needs to be in the bundle until then.
 *
 * The helpers below keep using `XLSX` as a module-level binding: they are all
 * reachable only from `exportToExcel`, which awaits the import first. That is
 * why this is a `let` rather than being threaded through ten signatures.
 */
import { captureProvenanceToken, provenanceForExport, provenanceLabels, ExportChangedError } from '../store/result-provenance';
import { provenanceTextLines, type ResultProvenance } from '../provenance/result-provenance';
import { runEngineActionAsync } from '../store/engine-action';
import { saveFile, runFileExport } from './save-file';
import { memberSectionLabel } from '../section/variable';
// Type-only: erased at build time, so it costs the bundle nothing.
import type * as Xlsx from 'xlsx';
type XlsxModule = typeof import('xlsx');
let XLSX!: XlsxModule;
import { exportMessages } from './containment';
import { rowsInUnits } from './table-units';
import { modelStore, resultsStore, uiStore } from '../store';
import { activePerCombo3D, activeCombinations } from '../store/active-results';
import { computeStationDemands } from '../engine/verification-service';
import type { AnalysisResults } from '../engine/types';
import type { AnalysisResults3D } from '../engine/types-3d';
import { t } from '../i18n';
import {
  TWO_D_DISPLACEMENT_LABELS,
  TWO_D_REACTION_LABELS,
  get2DDisplayDisplacementVertical,
  get2DDisplayMoment,
  get2DDisplayReactionVertical,
  get2DDisplayRotation,
  get2DDisplayedVertical,
} from '../geometry/coordinate-system';
import { coordLabels, shownCoords } from '../axes/display';
import { nodeShown3D, standingPlane } from '../axes/node-coords';
import { axesStore } from '../axes/axes.svelte';
import { axesStatement } from '../axes/statement';
import { combinationNameShown, namedCombinations } from '../axes/case-names';
import { supportNameShown, supportTypeShown } from '../axes/user-names';

interface ExcelExportOptions {
  filename?: string;
  /** The model's own sheets — members, nodes, materials, sections, shells. Default true. */
  includeModel?: boolean;
  includeResults?: boolean;
  /** No results or design anywhere in the workbook, extra sheets included: workspace containment does not apply. */
  modelOnly?: boolean;
  /**
   * Extra sheets to append, as arrays of arrays.
   *
   * The detailing bar schedule arrives this way: it is rendered from the DocumentModel by
   * `renderSchedule` and appended here rather than rebuilt, so the workbook the user
   * downloads contains the same numbers as the report and the drawings.
   */
  extraSheets?: ReadonlyArray<{ name: string; rows: (string | number)[][] }>;
  /**
   * Skip the standard model sheets and write only `extraSheets`.
   *
   * A bar schedule is a fabrication document; padding it with node coordinates and
   * reaction tables makes it harder to use, not more complete.
   */
  onlyExtras?: boolean;
  /**
   * Why there are no results: the solve the export ran first failed with this message. The
   * summary says so at the top, and every results sheet sends the reader to it instead of
   * coming out empty without a word.
   */
  solveError?: string;
  /**
   * Whether to add the provenance (status line, Provenance sheet). Default true: every workbook
   * of results says which build produced them and whether they are stale. False only for a caller
   * whose own sheets already carry it (the project workbook's cover).
   */
  provenance?: boolean;
}

/** The current export's solve failure; set for the length of one `exportToExcel`. */
let solveError: string | null = null;
/** The current export's provenance status line (STALE or current), for the summary's top. */
let summaryStatus: readonly [string, string] | null = null;

/** The line a results sheet carries in place of results the model could not produce. */
function blockedRow(): string[] {
  return [t('excel.resultsBlocked')];
}

/**
 * Resolve the spreadsheet library, or say that it could not be resolved.
 *
 * ── Why this returns null instead of throwing ──
 *
 * Splitting xlsx into its own chunk bought 142 KB off every public page, and
 * it introduced a failure mode that bundled code does not have: the import can
 * fail on its own. A deploy that replaced the hashed filename while a tab was
 * still open, a dropped connection, a proxy that blocks the request — none of
 * which could touch a library that was already in the chunk the app booted
 * from.
 *
 * Every caller is a click handler that does not await (`onclick={downloadExcel}`
 * and its two siblings), so a rejection here would surface as an unhandled
 * promise and NOTHING on screen: the reader presses Excel and the application
 * appears to ignore them. Reporting and returning null means every caller ends
 * the same way — the user has been told, and no path throws into a handler
 * that was never going to catch it.
 */
export async function loadXlsxModule(): Promise<XlsxModule | null> {
  try {
    XLSX ??= await import('xlsx');
    return XLSX;
  } catch (err) {
    console.error('[stabileo] the spreadsheet library failed to load:', err);
    uiStore.toast(t('excel.loadFailed'), 'error');
    return null;
  }
}

export const releaseLabel = (r?: { my: boolean; mz: boolean; t: boolean }): string => {
  if (!r) return '';
  const parts = [r.my && 'My', r.mz && 'Mz', r.t && 'T'].filter(Boolean);
  return parts.join('+');
};

function createSummarySheet(): Xlsx.WorkSheet {
  const status = summaryStatus;
  const is3D = uiStore.is3DWorkspace;
  const r3d = resultsStore.results3D;
  const r2d = resultsStore.results;
  const data: (string | number)[][] = [];

  data.push([`${t('excel.structuralAnalysis')} ${is3D ? '3D' : '2D'} - ${t('excel.summary')}`]);
  // The re-check status first (STALE or current); the full record is the Provenance sheet.
  if (status) data.push([status[0], status[1]]);
  if (!axesStore.frame.identity) data.push([axesStatement(t, axesStore.choice)]);
  data.push([]);

  if (solveError) {
    data.push([t('excel.solveFailed')]);
    data.push([solveError]);
    data.push([t('excel.solveFailedHint')]);
    data.push([]);
  }

  data.push([t('excel.model')]);
  data.push([t('excel.nodes'), modelStore.nodes.size]);
  data.push([t('excel.elements'), modelStore.elements.size]);
  data.push([t('excel.supports'), modelStore.supports.size]);
  data.push([t('excel.loads'), modelStore.loads.length]);
  data.push([]);

  if (is3D && r3d) {
    data.push([t('excel.maxResults')]);
    let maxDisp = 0, maxN = 0, maxVy = 0, maxVz = 0, maxMy = 0, maxMz = 0, maxMx = 0;
    for (const d of r3d.displacements) {
      const mag = Math.sqrt(d.ux ** 2 + d.uy ** 2 + d.uz ** 2);
      maxDisp = Math.max(maxDisp, mag);
    }
    for (const ef of r3d.elementForces) {
      maxN = Math.max(maxN, Math.abs(ef.nStart), Math.abs(ef.nEnd));
      maxVy = Math.max(maxVy, Math.abs(ef.vyStart), Math.abs(ef.vyEnd));
      maxVz = Math.max(maxVz, Math.abs(ef.vzStart), Math.abs(ef.vzEnd));
      maxMx = Math.max(maxMx, Math.abs(ef.mxStart), Math.abs(ef.mxEnd));
      maxMy = Math.max(maxMy, Math.abs(ef.myStart), Math.abs(ef.myEnd));
      maxMz = Math.max(maxMz, Math.abs(ef.mzStart), Math.abs(ef.mzEnd));
    }
    data.push([t('excel.maxDisplacement'), (maxDisp * 1000).toFixed(4), 'mm']);
    data.push([t('excel.maxN'), maxN.toFixed(2), 'kN']);
    data.push([t('excel.maxVy'), maxVy.toFixed(2), 'kN']);
    data.push([t('excel.maxVz'), maxVz.toFixed(2), 'kN']);
    data.push([t('excel.maxMx'), maxMx.toFixed(2), 'kN·m']);
    data.push([t('excel.maxMy'), maxMy.toFixed(2), 'kN·m']);
    data.push([t('excel.maxMz'), maxMz.toFixed(2), 'kN·m']);
    data.push([]);

    let sumFx = 0, sumFy = 0, sumFz = 0, sumMx2 = 0, sumMy2 = 0, sumMz2 = 0;
    for (const r of r3d.reactions) {
      const [fx, fy, fz] = resultComponents(axesStore.frame, r3d).vec(r.fx, r.fy, r.fz), [mx, my, mz] = resultComponents(axesStore.frame, r3d).rot(r.mx, r.my, r.mz);
      sumFx += fx; sumFy += fy; sumFz += fz;
      sumMx2 += mx; sumMy2 += my; sumMz2 += mz;
    }
    data.push([t('excel.equilibriumCheck')]);
    data.push(['ΣFx', sumFx.toFixed(4), 'kN']);
    data.push(['ΣFy', sumFy.toFixed(4), 'kN']);
    data.push(['ΣFz', sumFz.toFixed(4), 'kN']);
    data.push(['ΣMx', sumMx2.toFixed(4), 'kN·m']);
    data.push(['ΣMy', sumMy2.toFixed(4), 'kN·m']);
    data.push(['ΣMz', sumMz2.toFixed(4), 'kN·m']);
  } else if (r2d) {
    data.push([t('excel.maxResults')]);
    data.push([t('excel.maxDisplacement'), (resultsStore.maxDisplacement * 1000).toFixed(4), 'mm']);
    data.push([t('excel.maxMoment'), resultsStore.maxMoment.toFixed(2), 'kN·m']);
    data.push([t('excel.maxShear'), resultsStore.maxShear.toFixed(2), 'kN']);

    let maxAxial = 0;
    for (const ef of r2d.elementForces) {
      maxAxial = Math.max(maxAxial, Math.abs(ef.nStart), Math.abs(ef.nEnd));
    }
    data.push([t('excel.maxAxial'), maxAxial.toFixed(2), 'kN']);
    data.push([]);

    let sumRx = 0, sumRz = 0, sumMy = 0;
    for (const r of r2d.reactions) {
      sumRx += resultComponents(axesStore.frame, r2d).plane(r.rx, 'x');
      sumRz += resultComponents(axesStore.frame, r2d).plane(get2DDisplayReactionVertical(r), 'z');
      sumMy += resultComponents(axesStore.frame, r2d).plane(get2DDisplayMoment(r), 'rot');
    }
    data.push([t('excel.equilibriumCheck')]);
    data.push([`Σ${TWO_D_REACTION_LABELS.horizontal}`, sumRx.toFixed(4), 'kN']);
    data.push([`Σ${TWO_D_REACTION_LABELS.vertical}`, sumRz.toFixed(4), 'kN']);
    data.push([`Σ${TWO_D_REACTION_LABELS.moment}`, sumMy.toFixed(4), 'kN·m']);
  }

  const ws = XLSX.utils.aoa_to_sheet(rowsInUnits(data, uiStore.unitSystem));
  ws['!cols'] = [{ wch: 25 }, { wch: 15 }, { wch: 10 }];
  return ws;
}

/**
 * The members sheet's section-property headers. A member of variable section names its section
 * «I → J», but the A and I written beside it are the end-I section's, so when the model has one
 * the headers say so, as «Ni» and «Mi» already do; for a prismatic member Ai is just A.
 */
export function sectionPropertyHeaders(is3D: boolean, anyVariable: boolean): string[] {
  const end = anyVariable ? 'i' : '';
  return [`A${end} (m²)`, `Iy${end} (m⁴)`, ...(is3D ? [`Iz${end} (m⁴)`, `J${end} (m⁴)`] : [])];
}

function createElementsSheet(): Xlsx.WorkSheet {
  const is3D = uiStore.is3DWorkspace;
  const r3d = resultsStore.results3D;
  const r2d = resultsStore.results;
  const hasResults = is3D ? !!r3d : !!r2d;

  const anyVariable = [...modelStore.elements.values()].some((e) => e.variableSection);
  const headers = [
    'ID', t('excel.type'), t('excel.nodeI'), t('excel.nodeJ'), 'L (m)',
    t('excel.material'), 'E (MPa)',
    t('excel.section'), ...sectionPropertyHeaders(is3D, anyVariable),
  ];
  headers.push(t('excel.releaseI'), t('excel.releaseJ'));

  if (hasResults && is3D) {
    headers.push(
      'Ni (kN)', 'Nj (kN)',
      'Vyi (kN)', 'Vyj (kN)',
      'Vzi (kN)', 'Vzj (kN)',
      'Mxi (kN·m)', 'Mxj (kN·m)',
      'Myi (kN·m)', 'Myj (kN·m)',
      'Mzi (kN·m)', 'Mzj (kN·m)',
    );
  } else if (hasResults) {
    headers.push(
      'Ni (kN)', 'Nj (kN)',
      'Vi (kN)', 'Vj (kN)',
      'Mi (kN·m)', 'Mj (kN·m)',
      '|N|max', '|V|max', '|M|max'
    );
  }

  const data: (string | number)[][] = [headers];

  for (const elem of modelStore.elements.values()) {
    const mat = modelStore.materials.get(elem.materialId);
    const sec = modelStore.sections.get(elem.sectionId);
    const L = modelStore.getElementLength(elem.id);

    const row: (string | number)[] = [
      elem.id,
      elem.type === 'frame' ? t('table.frame') : t('table.truss'),
      elem.nodeI, elem.nodeJ,
      Number(L.toFixed(4)),
      mat?.name ?? '-', mat?.e ?? 0,
      sec ? memberSectionLabel(modelStore.sections, elem) : '-', sec?.a ?? 0, sec?.iy ?? sec?.iz ?? 0,
    ];
    if (is3D) row.push(sec?.iz ?? 0, sec?.j ?? 0);
    row.push(releaseLabel(elem.releaseI), releaseLabel(elem.releaseJ));

    if (hasResults && is3D && r3d) {
      const f = r3d.elementForces.find(f => f.elementId === elem.id);
      if (f) {
        row.push(
          Number(f.nStart.toFixed(4)), Number(f.nEnd.toFixed(4)),
          Number(f.vyStart.toFixed(4)), Number(f.vyEnd.toFixed(4)),
          Number(f.vzStart.toFixed(4)), Number(f.vzEnd.toFixed(4)),
          Number(f.mxStart.toFixed(4)), Number(f.mxEnd.toFixed(4)),
          Number(f.myStart.toFixed(4)), Number(f.myEnd.toFixed(4)),
          Number(f.mzStart.toFixed(4)), Number(f.mzEnd.toFixed(4)),
        );
      } else {
        for (let i = 0; i < 12; i++) row.push('-');
      }
    } else if (hasResults && r2d) {
      const forces = r2d.elementForces.find(f => f.elementId === elem.id);
      if (forces) {
        row.push(
          Number(forces.nStart.toFixed(4)), Number(forces.nEnd.toFixed(4)),
          Number(forces.vStart.toFixed(4)), Number(forces.vEnd.toFixed(4)),
          Number(forces.mStart.toFixed(4)), Number(forces.mEnd.toFixed(4)),
          Number(Math.max(Math.abs(forces.nStart), Math.abs(forces.nEnd)).toFixed(4)),
          Number(Math.max(Math.abs(forces.vStart), Math.abs(forces.vEnd)).toFixed(4)),
          Number(Math.max(Math.abs(forces.mStart), Math.abs(forces.mEnd)).toFixed(4)),
        );
      } else {
        row.push('-', '-', '-', '-', '-', '-', '-', '-', '-');
      }
    }

    data.push(row);
  }
  if (solveError) data.push([], blockedRow());

  const ws = XLSX.utils.aoa_to_sheet(rowsInUnits(data, uiStore.unitSystem));
  ws['!cols'] = headers.map(() => ({ wch: 12 }));
  return ws;
}

function createNodesSheet(): Xlsx.WorkSheet {
  const is3D = uiStore.is3DWorkspace;
  const r3d = resultsStore.results3D;
  const r2d = resultsStore.results;
  const hasResults = is3D ? !!r3d : !!r2d;

  const headers = ['ID', ...coordLabels(is3D).map((l) => `${l} (m)`)];
  if (hasResults) {
    if (is3D) {
      headers.push('ux (mm)', 'uy (mm)', 'uz (mm)', 'θx (mrad)', 'θy (mrad)', 'θz (mrad)');
    } else {
      headers.push(`${TWO_D_DISPLACEMENT_LABELS.horizontal} (mm)`, `${TWO_D_DISPLACEMENT_LABELS.vertical} (mm)`, `${TWO_D_DISPLACEMENT_LABELS.rotation} (mrad)`);
    }
  }

  const data: (string | number)[][] = [headers];

  const upright = is3D && standingPlane();
  for (const node of modelStore.nodes.values()) {
    const row: (string | number)[] = [
      node.id,
      ...(is3D ? nodeShown3D(node, upright) : shownCoords({ x: node.x, y: get2DDisplayedVertical(node) }, false)).map((c) => Number(c.toFixed(4))),
    ];

    if (hasResults && is3D && r3d) {
      const d = r3d.displacements.find(d => d.nodeId === node.id);
      if (d) {
        row.push(...[...resultComponents(axesStore.frame, r3d).vec(d.ux, d.uy, d.uz), ...resultComponents(axesStore.frame, r3d).rot(d.rx, d.ry, d.rz)].map((v) => Number((v * 1000).toFixed(4))));
      } else {
        row.push('-', '-', '-', '-', '-', '-');
      }
    } else if (hasResults && r2d) {
      const disp = r2d.displacements.find(d => d.nodeId === node.id);
      if (disp) {
        row.push(
          Number((resultComponents(axesStore.frame, r2d).plane(disp.ux, 'x') * 1000).toFixed(4)),
          Number((resultComponents(axesStore.frame, r2d).plane(get2DDisplayDisplacementVertical(disp), 'z') * 1000).toFixed(4)),
          Number((resultComponents(axesStore.frame, r2d).plane(get2DDisplayRotation(disp), 'rot') * 1000).toFixed(4)),
        );
      } else {
        row.push('-', '-', '-');
      }
    }

    data.push(row);
  }
  if (solveError) data.push([], blockedRow());

  const ws = XLSX.utils.aoa_to_sheet(rowsInUnits(data, uiStore.unitSystem));
  ws['!cols'] = headers.map(() => ({ wch: 12 }));
  return ws;
}

function createReactionsSheet(): Xlsx.WorkSheet {
  const is3D = uiStore.is3DWorkspace;
  const r3d = resultsStore.results3D;
  const r2d = resultsStore.results;

  if (!r3d && !r2d) {
    return XLSX.utils.aoa_to_sheet([solveError ? blockedRow() : [t('excel.noResults')]]);
  }

  if (is3D && r3d) {
    const headers = [t('excel.node'), t('excel.type'), 'Fx (kN)', 'Fy (kN)', 'Fz (kN)', 'Mx (kN·m)', 'My (kN·m)', 'Mz (kN·m)'];
    const data: (string | number)[][] = [headers];

    const shown = r3d.reactions.map((r) => {
      const [fx, fy, fz] = resultComponents(axesStore.frame, r3d).vec(r.fx, r.fy, r.fz);
      const [mx, my, mz] = resultComponents(axesStore.frame, r3d).rot(r.mx, r.my, r.mz);
      return { nodeId: r.nodeId, fx, fy, fz, mx, my, mz };
    });
    for (const r of shown) {
      const sup = [...modelStore.supports.values()].find(s => s.nodeId === r.nodeId);
      data.push([
        r.nodeId, sup ? supportTypeShown(sup.type, is3D) : '-',
        Number(r.fx.toFixed(4)), Number(r.fy.toFixed(4)), Number(r.fz.toFixed(4)),
        Number(r.mx.toFixed(4)), Number(r.my.toFixed(4)), Number(r.mz.toFixed(4)),
      ]);
    }

    const totals = shown.reduce(
      (a, r) => ({ fx: a.fx + r.fx, fy: a.fy + r.fy, fz: a.fz + r.fz, mx: a.mx + r.mx, my: a.my + r.my, mz: a.mz + r.mz }),
      { fx: 0, fy: 0, fz: 0, mx: 0, my: 0, mz: 0 }
    );
    data.push([]);
    data.push([
      t('excel.total'), '',
      Number(totals.fx.toFixed(4)), Number(totals.fy.toFixed(4)), Number(totals.fz.toFixed(4)),
      Number(totals.mx.toFixed(4)), Number(totals.my.toFixed(4)), Number(totals.mz.toFixed(4)),
    ]);

    const ws = XLSX.utils.aoa_to_sheet(rowsInUnits(data, uiStore.unitSystem));
    ws['!cols'] = headers.map(() => ({ wch: 12 }));
    return ws;
  }

  // 2D fallback
  const headers = [t('excel.node'), t('excel.supportType'), `${TWO_D_REACTION_LABELS.horizontal} (kN)`, `${TWO_D_REACTION_LABELS.vertical} (kN)`, `${TWO_D_REACTION_LABELS.moment} (kN·m)`];
  const data: (string | number)[][] = [headers];

  for (const r of r2d!.reactions) {
    const sup = [...modelStore.supports.values()].find(s => s.nodeId === r.nodeId);
    const supType = sup ? ({
      fixed: t('excel.fixed'), pinned: t('excel.pinned'),
      rollerX: t('excel.rollerX'), rollerY: t('excel.rollerY'), rollerZ: t('excel.rollerY'), spring: t('excel.spring'),
      fixed3d: t('excel.fixed'), pinned3d: t('excel.pinned'),
      rollerXY: t('selEntity.supRollerXY'), rollerXZ: t('selEntity.supRollerXZ'), rollerYZ: t('selEntity.supRollerYZ'),
      spring3d: t('excel.spring'), custom3d: t('selEntity.supCustom3d'),
    } as Record<string, string>)[sup.type] ?? sup.type : '-';
    const supShown = sup ? supportNameShown(sup.type, supType, false) : supType;

    data.push([
      r.nodeId, supShown,
      Number(resultComponents(axesStore.frame, r2d).plane(r.rx, 'x').toFixed(4)), Number(resultComponents(axesStore.frame, r2d).plane(get2DDisplayReactionVertical(r), 'z').toFixed(4)), Number(resultComponents(axesStore.frame, r2d).plane(get2DDisplayMoment(r), 'rot').toFixed(4)),
    ]);
  }

  const totals = r2d!.reactions.reduce(
    (acc, r) => ({ rx: acc.rx + resultComponents(axesStore.frame, r2d).plane(r.rx, 'x'), rz: acc.rz + resultComponents(axesStore.frame, r2d).plane(get2DDisplayReactionVertical(r), 'z'), my: acc.my + resultComponents(axesStore.frame, r2d).plane(get2DDisplayMoment(r), 'rot') }),
    { rx: 0, rz: 0, my: 0 }
  );
  data.push([]);
  data.push([t('excel.total'), '', Number(totals.rx.toFixed(4)), Number(totals.rz.toFixed(4)), Number(totals.my.toFixed(4))]);

  const ws = XLSX.utils.aoa_to_sheet(rowsInUnits(data, uiStore.unitSystem));
  ws['!cols'] = [{ wch: 8 }, { wch: 14 }, { wch: 12 }, { wch: 12 }, { wch: 14 }];
  return ws;
}

function createMaterialsSheet(): Xlsx.WorkSheet {
  const headers = ['ID', t('excel.name'), 'E (MPa)', 'ν', 'ρ (kN/m³)', 'fy (MPa)'];
  const data: (string | number)[][] = [headers];

  for (const mat of modelStore.materials.values()) {
    data.push([mat.id, mat.name, mat.e, mat.nu, mat.rho, mat.fy ?? '-']);
  }

  const ws = XLSX.utils.aoa_to_sheet(rowsInUnits(data, uiStore.unitSystem));
  ws['!cols'] = [{ wch: 5 }, { wch: 20 }, { wch: 12 }, { wch: 8 }, { wch: 12 }, { wch: 12 }];
  return ws;
}

function createSectionsSheet(): Xlsx.WorkSheet {
  const is3D = uiStore.is3DWorkspace;
  const headers = ['ID', t('excel.name'), t('excel.shape'), 'A (m²)', 'Iy (m⁴)'];
  if (is3D) headers.push('Iz (m⁴)', 'J (m⁴)');
  headers.push('b (m)', 'h (m)', 'tw (m)', 'tf (m)');

  const data: (string | number)[][] = [headers];

  for (const sec of modelStore.sections.values()) {
    const row: (string | number)[] = [sec.id, sec.name, sec.shape ?? 'rect', sec.a, sec.iy ?? sec.iz];
    if (is3D) row.push(sec.iz, sec.j ?? '-');
    row.push(sec.b ?? '-', sec.h ?? '-', sec.tw ?? '-', sec.tf ?? '-');
    data.push(row);
  }

  const ws = XLSX.utils.aoa_to_sheet(rowsInUnits(data, uiStore.unitSystem));
  ws['!cols'] = headers.map(() => ({ wch: 12 }));
  return ws;
}


/**
 * The shells — plates and quads in one sheet.
 *
 * They were absent entirely, which for a model built around a slab meant an
 * export that described the frame holding it up and not the thing being held.
 * One sheet rather than two because the reader's unit is "the shells in this
 * model"; the node count says which kind each row is.
 */
function createShellsSheet(): Xlsx.WorkSheet {
  const headers = ['ID', t('excel.type'), t('excel.nodes'), t('excel.material'), 'e (m)'];
  const data: (string | number)[][] = [headers];

  for (const p of modelStore.plates.values()) {
    data.push([p.id, t('excel.plateType'), (p.nodes ?? []).join(' '),
      modelStore.materials.get(p.materialId)?.name ?? p.materialId, p.thickness]);
  }
  for (const q of modelStore.quads.values()) {
    data.push([q.id, t('excel.quadType'), (q.nodes ?? []).join(' '),
      modelStore.materials.get(q.materialId)?.name ?? q.materialId, q.thickness]);
  }

  if (data.length === 1) data.push([t('excel.noShells')]);
  const ws = XLSX.utils.aoa_to_sheet(rowsInUnits(data, uiStore.unitSystem));
  ws['!cols'] = headers.map(() => ({ wch: 14 }));
  return ws;
}

/**
 * What each combination asked for, and the envelope over all of them.
 *
 * A solved model with combinations was exported as though it had one load
 * case: the summary reported a single set of maxima and nothing said which
 * combination produced them. For anyone checking a design that is the whole
 * question — the envelope is what a section is sized for, and the governing
 * combination is what you cite.
 */
function createCombinationsSheet(): Xlsx.WorkSheet {
  const headers = [t('excel.combination'), t('excel.maxDisplacement') + ' (mm)',
    t('excel.maxMoment') + ' (kN·m)', t('excel.maxShear') + ' (kN)', t('excel.maxAxial') + ' (kN)'];
  const data: (string | number)[][] = [headers, ...combinationPeakRows()];
  if (data.length === 1) data.push([t('excel.noCombinations')]);
  const ws = XLSX.utils.aoa_to_sheet(rowsInUnits(data, uiStore.unitSystem));
  ws['!cols'] = headers.map(() => ({ wch: 18 }));
  return ws;
}

/**
 * Whether the workbook has a Combinations sheet: combinations solved, and shown. Basic with its
 * load cases switched off keeps the combinations solved before, and shows none of them — not on
 * screen, not in the report — and the workbook still listed them.
 */
export function exportsCombinations(): boolean {
  return uiStore.showLoadCasePicker && resultsStore.hasCombinations;
}

/** One row per combination: its name, and its peak displacement (mm), moment, shear and axial force. */
export function combinationPeakRows(): Array<[string, number, number, number, number]> {
  const is3D = uiStore.is3DWorkspace;
  const data: Array<[string, number, number, number, number]> = [];

  /*
   * The force peaks used to read one guessed set of field names for both dimensions (`mz`, `vy`,
   * `n`, `momentI`…) that neither result type has, so every force column of this sheet was zero
   * for every combination — in a sheet whose whole purpose is to say which combination produces
   * the largest force. In 3D they are now read ALONG each member, at the stations design uses
   * (`computeStationDemands`), because the member ends miss the midspan moment of every beam
   * carrying a span load. Displacements are nodal.
   */
  type Peaks = { disp: number; moment: number; shear: number; axial: number };
  const absMax = (vals: number[]) => vals.reduce((m, v) => (Number.isFinite(v) ? Math.max(m, Math.abs(v)) : m), 0);
  const peaks2D = (r: AnalysisResults): Peaks => ({
    disp: r.displacements.reduce((m, d) => Math.max(m, Math.hypot(d.ux, d.uz)), 0),
    moment: absMax(r.elementForces.flatMap((f) => [f.mStart, f.mEnd])),
    shear: absMax(r.elementForces.flatMap((f) => [f.vStart, f.vEnd])),
    axial: absMax(r.elementForces.flatMap((f) => [f.nStart, f.nEnd])),
  });

  let rows: Array<[number, Peaks]>;
  if (is3D) {
    // In PRO the sheet lists the combinations design reads: the active list.
    const perCombo = activePerCombo3D();
    const md = { elements: modelStore.elements, nodes: modelStore.nodes, sections: modelStore.sections, materials: modelStore.materials, supports: modelStore.supports };
    const { stations } = computeStationDemands(perCombo, namedCombinations(activeCombinations()), md as never);
    const along = new Map<number, Omit<Peaks, 'disp'>>();
    for (const esr of stations.values()) {
      for (const cr of esr.comboResults) {
        const p = along.get(cr.comboId) ?? { moment: 0, shear: 0, axial: 0 };
        p.moment = Math.max(p.moment, absMax(cr.stations.flatMap((st) => [st.my, st.mz])));
        p.shear = Math.max(p.shear, absMax(cr.stations.flatMap((st) => [st.vy, st.vz])));
        p.axial = Math.max(p.axial, absMax(cr.stations.map((st) => st.n)));
        along.set(cr.comboId, p);
      }
    }
    rows = [...perCombo].map(([id, r]: [number, AnalysisResults3D]) => [id, {
      disp: r.displacements.reduce((m, d) => Math.max(m, Math.hypot(d.ux, d.uy, d.uz)), 0),
      ...(along.get(id) ?? { moment: 0, shear: 0, axial: 0 }),
    }]);
  } else {
    rows = [...resultsStore.perCombo].map(([id, r]) => [id, peaks2D(r)]);
  }
  const comboName = new Map(modelStore.model.combinations.map((c) => [c.id, combinationNameShown(c)]));
  for (const [id, p] of rows) {
    data.push([
      comboName.get(id) ?? String(id),
      Number((p.disp * 1000).toFixed(4)),
      Number(p.moment.toFixed(2)),
      Number(p.shear.toFixed(2)),
      Number(p.axial.toFixed(2)),
    ]);
  }
  return data;
}

export function saveWorkbook(X: XlsxModule, wb: Xlsx.WorkBook, filename: string, sources?: unknown): void {
  saveFile(filename, () => new Blob([X.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'export', sources);
}

/**
 * Write the workbook. False when it was not written (said to the reader already). Its result
 * sheets read station forces and checks from the engine; without it, or when it refuses, the
 * export says so (an error toast) instead of failing silently.
 */
export async function exportToExcel(options: ExcelExportOptions = {}): Promise<boolean> {
  const sources = options.modelOnly && (options.onlyExtras || options.includeResults === false) ? [] : undefined;
  return runFileExport(async check => {
    const wb = await runEngineActionAsync(() => buildExcelWorkbook(options));
    if (!wb || !check()) return false;
    saveWorkbook(XLSX, wb, options.filename ?? 'analisis-estructural.xlsx', sources);
    return true;
  }, false, 'export', sources);
}

/**
 * The workbook `exportToExcel` writes, or null when it is not written (the library did not load,
 * or the project moved while the provenance was prepared: said to the reader).
 *
 * Every workbook carries its provenance: a status line (STALE or current) on the summary (when it
 * has one) and a Provenance sheet, prepared like every export's
 * (`provenanceForExport`: engine hashes awaited, bound to the state the export started on).
 */
export async function buildExcelWorkbook(options: ExcelExportOptions = {}): Promise<Xlsx.WorkBook | null> {
  const token = options.provenance === false ? null : captureProvenanceToken();
  if (!(await loadXlsxModule())) return null;
  let record: ResultProvenance | null = null;
  if (token) {
    try {
      record = await provenanceForExport(token);
    } catch (e) {
      if (e instanceof ExportChangedError) { uiStore.toast(e.message, 'error'); return null; }
      throw e;
    }
  }

  /*
   * Everything below reads the stores, and it reads them AFTER the await.
   *
   * Only the first export of a session actually waits — the module is cached
   * afterwards — and nobody edits a model between pressing a button and the
   * file arriving. But the workbook is a snapshot taken at resolution, not at
   * the click, and in an application that spends this much effort on a result
   * matching the model that produced it, that is worth saying out loud rather
   * than leaving for someone to discover.
   */
  const {
    includeModel = true,
    includeResults = true,
    extraSheets = [],
    onlyExtras = false,
  } = options;
  solveError = options.solveError ?? null;

  const is3D = uiStore.is3DWorkspace;
  const hasResults = is3D ? !!resultsStore.results3D : !!resultsStore.results;

  const warnings = options.modelOnly && (onlyExtras || !includeResults) ? [] : exportMessages();
  if (warnings === null) return null;
  const wb = XLSX.utils.book_new();
  const callerWarnings = extraSheets.filter(s => s.name.slice(0, 31) === 'Warnings').flatMap(s => s.rows as (string | number)[][]);
  const callerCells = new Set(callerWarnings.flat().map(String));
  const warningRows = [...warnings.filter(message => !callerCells.has(message)).map(message => [message]), ...callerWarnings];
  if (warningRows.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(warningRows), 'Warnings');

  const provenanceLines = record ? provenanceTextLines(record, provenanceLabels()) : null;
  if (!onlyExtras) {
    summaryStatus = provenanceLines?.[0] ?? null;
    XLSX.utils.book_append_sheet(wb, createSummarySheet(), t('excel.sheetSummary'));
    if (includeModel) {
      XLSX.utils.book_append_sheet(wb, createElementsSheet(), t('excel.sheetElements'));
      XLSX.utils.book_append_sheet(wb, createNodesSheet(), t('excel.sheetNodes'));
    }

    // A failed solve still gets its Reactions sheet, saying where the reason is.
    if (includeResults && (hasResults || solveError)) {
      XLSX.utils.book_append_sheet(wb, createReactionsSheet(), t('excel.sheetReactions'));
    }

    if (includeModel) {
      XLSX.utils.book_append_sheet(wb, createMaterialsSheet(), t('excel.sheetMaterials'));
      XLSX.utils.book_append_sheet(wb, createSectionsSheet(), t('excel.sheetSections'));
    }

    /*
     * Only when there is something to say. An empty Shells tab on every beam
     * export is a question the reader has to dismiss each time.
     */
    if (includeModel && (modelStore.plates.size > 0 || modelStore.quads.size > 0)) {
      XLSX.utils.book_append_sheet(wb, createShellsSheet(), t('excel.sheetShells'));
    }
    if (includeResults && exportsCombinations()) {
      XLSX.utils.book_append_sheet(wb, createCombinationsSheet(), t('excel.sheetCombinations'));
    }
  }

  if (provenanceLines) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(provenanceLines.map(([k, v]) => [k, v])), t('provenance.title').slice(0, 31));
  }

  for (const extra of extraSheets) {
    if (extra.name.slice(0, 31) === 'Warnings') continue;
    XLSX.utils.book_append_sheet(
      wb, XLSX.utils.aoa_to_sheet(extra.rows as (string | number)[][]),
      extra.name.slice(0, 31));
  }

  solveError = null;
  summaryStatus = null;
  return wb;
}
