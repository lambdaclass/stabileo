/**
 * What a joint report reads from the project: its details as the memoria names them, and for each
 * joint asked for its study, the joint as the engine takes it, its geometry and the results of its
 * last analysis when that analysis is of the joint as it stands. A joint that was never analysed,
 * or was changed since, enters with its model and bill of materials and is said to be unanalysed.
 */
import { modelStore } from '../../store/model.svelte';
import { jointStudies } from '../../store/joint-studies.svelte';
import { currentRevision } from '../../model/project-info';
import { APP_VERSION } from '../../build-info';
import { DEFAULT_RATES } from './bom';
import type { JointReportInput, StudyReportData } from './render';

export function projectOf(fallback: string): JointReportInput['project'] {
  const m = modelStore.model, info = m.projectInfo, tb = m.detailing?.titleBlock;
  const rev = currentRevision(info);
  return {
    name: tb?.project || info?.job || fallback,
    ...(info?.client ? { client: info.client } : {}), ...(info?.site ? { site: info.site } : {}), ...(info?.jobNumber ? { jobNumber: info.jobNumber } : {}),
    ...(info?.designer ? { designer: info.designer.name } : {}), ...(info?.checker ? { checker: info.checker.name } : {}),
    date: new Date().toISOString().slice(0, 10), ...(rev ? { revision: rev.code } : {}),
  };
}

/** The data of one study for its report. */
export function studyData(id: number): StudyReportData | null {
  const study = jointStudies.get(id);
  if (!study) return null;
  const build = jointStudies.build(id);
  if (!build || !('input' in build)) return { study, input: null, blocked: build ? build.message ?? build.blockedKey : '', geometry: null, cases: [] };
  const run = jointStudies.runOf(id);
  const current = jointStudies.current(id);
  const geometry = current && run?.geometry ? run.geometry : build.geometry;
  const stability = jointStudies.stabilityCurrent(id) ? jointStudies.stabilityOf(id) : null;
  const mesh = jointStudies.meshCurrent(id) ? jointStudies.meshOf(id) : null;
  return {
    study, input: build.input, geometry, left: build.left, cases: current && run ? run.cases : study.cases.map(() => null), ...(current && run ? { seconds: run.seconds } : {}),
    ...(stability && stability.status === 'done' && (stability.buckling || stability.stiffness) ? { stability: { buckling: stability.buckling, stiffness: stability.stiffness } } : {}),
    ...(mesh && mesh.status === 'done' ? { mesh: { caseId: mesh.caseId, meshes: mesh.meshes, quantities: mesh.quantities } } : {}),
  };
}

export function reportInput(ids: readonly number[], projectFallback: string): JointReportInput {
  return {
    project: projectOf(projectFallback),
    studies: ids.map(studyData).filter((d): d is StudyReportData => !!d),
    rates: modelStore.model.jointStudies?.rates ?? DEFAULT_RATES,
    program: { version: APP_VERSION },
  };
}
