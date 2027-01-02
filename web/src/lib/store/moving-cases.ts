/**
 * A vehicle as static load cases, one per position along its path, a step apart: alternatives of
 * one group, so each combination takes one position at a time (`combination-cases.ts`), and the
 * envelope over the combinations is the vehicle's own over those positions. Traffic cases (Tr),
 * combined as imposed loads. One undo step.
 *
 * Every train the vehicle stands for (each spacing of its variable gap, `vehicleTrains`) and, for a
 * train that is not symmetric, both ways along the path (`positionPasses`): the sweep's positions.
 * They used to be the first spacing's forward pass alone, so a continuous beam's pier moment, which
 * the longer spacings govern, came out short of the sweep (HS20 over 2 × 10 m: −244,8 kN·m for
 * −289,2). All of them go in one group: a combination takes one train at one position.
 *
 * The count is checked before anything is built: a step of a few millimetres made the list first.
 */
import { modelStore, type Load } from './model.svelte';
import { uiStore } from './ui.svelte';
import { t, tp } from '../i18n';
import { buildSolverInput3D } from '../engine/solver-service';
import { withoutSettlement } from '../engine/settlement-case';
import { buildPath3D } from '../engine/moving-loads-3d';
import { forceAtEnd, loadsFromNodes } from '../engine/rigid-end-loads';
import { alignSecondLine, movingGroup, passCount, positionPasses, trainModelLoads } from '../engine/vehicles';
import { errorText } from '../utils/error-text';
import { referenceStation } from '../engine/moving-axle-station';
import { localizeEngineText } from '../i18n/engine-text';
import type { LoadTrain } from '../engine/moving-loads';

/** The most cases one run writes: more is a step to widen. */
export const MAX_POSITION_CASES = 150;

/** The alternatives group of a vehicle's position cases. */
export { movingGroup };

/** The members without their offsets: the path runs from node to node, and its ends are nodes of the model. */
const nodeToNode = (elements: typeof modelStore.model.elements) =>
  new Map([...elements].map(([id, e]) => [id, 'offset' in e && e.offset ? { ...e, offset: undefined } : e]));

/**
 * Writes the cases of `trains` (one vehicle's, named `vehicle`) along the path, the second wheel
 * line run the first one's way (`alignSecondLine`). `notes` says what the second line does not
 * match, and when another vehicle's group multiplies the combinations.
 */
export function addPositionCases(
  vehicle: string, trains: readonly LoadTrain[], pathIds: number[], path2Ids: number[], step: number, gauge?: number | null,
): { cases: number; notes: Array<{ key: string; params: Record<string, number> }> } | { error: string } {
  if (trains.length === 0 || trains.every((tr) => tr.axles.every((a) => a.weight === 0))) return { error: t('moving.noAxles') };
  let base: ReturnType<typeof buildSolverInput3D>;
  let path: ReturnType<typeof buildPath3D>;
  let raw2: ReturnType<typeof buildPath3D>;
  try {
    base = buildSolverInput3D({ ...modelStore.model, elements: nodeToNode(modelStore.model.elements), supports: withoutSettlement(modelStore.model.supports) } as never, false, uiStore.axisConvention3D === 'leftHand');
    if (!base) return { error: t('moving.noModel') };
    path = buildPath3D(base, pathIds);
    raw2 = path2Ids.length ? buildPath3D(base, path2Ids) : null;
  } catch (e) {
    // What the builder refuses (a semi-rigid end it cannot model) is said, not thrown past the panel.
    return { error: localizeEngineText(errorText(e, 'Error')) };
  }
  if (!path) return { error: t('moving.notAChain') };
  if (path2Ids.length && !raw2) return { error: t('moving.notAChain') };
  const line2 = raw2 ? alignSecondLine(base.nodes, path, raw2, gauge) : null;
  const total = path.reduce((s, p) => s + p.length, 0);
  const endRoundoff = path.at(-1)!.endRoundoff;
  let n: number;
  try { n = trains.reduce((s, tr) => s + passCount(tr, total, step, endRoundoff), 0); }
  catch (error) { return { error: localizeEngineText(errorText(error, 'Error')) }; }
  if (n > MAX_POSITION_CASES) return { error: tp('moving.tooManyPositions', { n, max: MAX_POSITION_CASES, spacings: trains.length }) };
  const group = movingGroup(vehicle);
  // Raw (an i18n key and its values in SI): the panel words them in the display units.
  const notes = [...(line2?.notes ?? [])];
  // Another vehicle's group multiplies the combinations: each takes one position of every group.
  const others = new Map<string, number>();
  for (const lc of modelStore.model.loadCases) {
    if (lc.alternatives?.startsWith('move:') && lc.alternatives !== group) others.set(lc.alternatives, (others.get(lc.alternatives) ?? 0) + 1);
  }
  if (others.size > 0) {
    const mine = n + modelStore.model.loadCases.filter((lc) => lc.alternatives === group).length;
    notes.push({ key: 'moving.groupsMultiply', params: { groups: others.size + 1, n: [...others.values()].reduce((p, k) => p * k, mine) } });
  }
  const cases: Array<{ title: string; loads: ReturnType<typeof trainModelLoads> }> = [];
  try {
    for (const train of trains) {
      for (const pass of positionPasses(train, total, step, endRoundoff)) {
        for (const r of pass.refs) {
          cases.push({
            title: tp(pass.reversed ? 'moving.positionCaseBack' : 'moving.positionCase', { name: train.name, x: referenceStation(r).toFixed(2) }),
            loads: trainModelLoads(pass.train, r, path, line2?.path2 ?? null, 0),
          });
        }
      }
    }
  } catch (error) {
    return { error: localizeEngineText(errorText(error, 'Error')) };
  }
  const members = [...pathIds, ...path2Ids].map((id) => modelStore.elements.get(id)).filter((e) => !!e);
  const onModel = (l: (typeof cases)[number]['loads'][number]): Load[] => {
    if (l.type !== 'nodal3d') return loadsFromNodes(modelStore.model, l, false);
    const over = members.find((e) => e.nodeI === l.data.nodeId || e.nodeJ === l.data.nodeId);
    if (!over) return [l];
    const { m: [mx, my, mz] } = forceAtEnd(modelStore.model, over as never, over.nodeI === l.data.nodeId ? 'i' : 'j', [0, 0, l.data.fz]);
    return [{ ...l, data: { ...l.data, mx, my, mz } }];
  };
  modelStore.bulkMutate(() => {
    for (const { title, loads } of cases) {
      const id = modelStore.addLoadCase(title, 'Tr', { alternatives: group });
      for (const load of loads.flatMap(onModel)) modelStore.addLoadEntry({ ...load, data: { ...load.data, caseId: id } } as typeof load);
    }
  });
  return { cases: cases.length, notes };
}
