/** `edit_plates` and `plate_results`: slabs and walls made, changed, loaded and read. */
import { modelStore } from '../store/model.svelte';
import { resultsStore } from '../store/results.svelte';
import type { AnalysisResults3D } from '../engine/types-3d';
import { built, selfWeightNote } from './answers';
import { alongLine, keyOf, meshError, plateExtremes, PLATE_QUANTITIES, type PlateQuantity, type PlateResultSet } from './plate-results';
import { plateRegions, type PlateRegion } from './plate-regions';
import { editPlates, hasPlates } from './plates';
import { verificationOf, resultsFor } from './results';
import { defaultCaseId, loadedCases, noResult, scopeName, scopeOf } from './scope';
import { validityFields, validityOf } from './validity';
import { ToolRefusal } from './refusal';
import { HOLD, KEYS, PLATE_ITEM, PLATE_LOAD_ITEM, POINT, SOIL } from './plate-schema';
import { MODEL_ARG, type McpTool } from './tool';

const editPlatesTool: McpTool = {
  name: 'edit_plates',
  title: 'Slabs and walls',
  description: 'Add, change, load and remove flat plates (slabs, walls, rafts), with openings, supported sides and elastic soil. The server meshes them when the call ends, in 4-node shell elements (bending, shear and membrane), and joins them to every member and plate they touch: a beam along a slab is cut at the mesh\'s nodes, and the answer says which members took its place. Beam and slab share one line, without eccentricity. A change meshes again, loads included. Read them with plate_results. A mesh that came with an imported model is made plates too.',
  inputSchema: {
    type: 'object',
    properties: {
      model: MODEL_ARG,
      add: { type: 'array', items: PLATE_ITEM },
      set: { type: 'array', items: { type: 'object', properties: { plate: { type: 'string', description: 'Id or name' }, thickness_m: { type: 'number' }, material: { type: 'string' }, mesh_m: { type: 'number' }, hold: { type: 'array', items: HOLD.items }, soil: { type: 'object', properties: SOIL.properties, required: SOIL.required }, remove_soil: { type: 'boolean' } }, required: ['plate'] } },
      add_loads: { type: 'array', items: PLATE_LOAD_ITEM },
      remove_loads: { type: 'array', items: { type: 'object', properties: { plate: { type: 'string' }, case: { type: 'string', description: 'Default: every case' } }, required: ['plate'] } },
      remove: { ...KEYS, description: 'Plates to remove, by id or name' },
    },
  },
  ui: true,
  run: async (args, ws) => {
    const m = ws.use(args.model);
    const changed: string[] = [];
    ws.change(m, 'edit_plates', () => modelStore.batch(() => editPlates(args as Record<string, any>, changed, defaultCaseId)));
    return built(m, { changed });
  },
};

const SIGNS = 'In the plate\'s axes: u along its first side, n its normal (upward on a slab), v = n × u. m_uu is the moment of the fibres along u, positive when it pulls the face opposite n: the bottom of a slab. A slab spanning in u bends in m_uu, and its bottom bars along u carry it. n positive in tension. w is the movement along n, negative down in a slab. Values are the elements\' own, at their centres.';

const MAX_PLATES = 40;

function regionNamed(key: string, regions: readonly PlateRegion[]): PlateRegion {
  const k = key.trim().toLowerCase();
  const found = regions.filter((r) => String(r.id).toLowerCase() === k || r.name.trim().toLowerCase() === k);
  if (found.length !== 1) throw new ToolRefusal(`${found.length ? 'Several plates are' : 'No plate is'} called "${key}".`, `The plates are ${regions.slice(0, 60).map((r) => `"${r.name}"`).join(', ')}.`);
  return found[0]!;
}

const plateResults: McpTool = {
  name: 'plate_results',
  title: 'Results of slabs and walls',
  description: 'For each plate, in a named load case or combination, or with envelope over every combination: the largest and smallest bending moments, membrane forces, transverse shears and deflection, each with where it is and the bound the engine certified for it, and the largest Von Mises stress with its face. With line, one quantity along a straight line on a plate. The certificate covers the solution of the meshed model; mesh_error estimates the error of the mesh itself. A moment over a column or at a re-entrant corner grows as the mesh is refined: design it on the average over a strip, not on the peak.',
  inputSchema: {
    type: 'object',
    properties: {
      model: MODEL_ARG,
      plates: { ...KEYS, description: `Ids or names. Default: every plate, at most ${MAX_PLATES}` },
      case: { type: 'string', description: 'Load case by id, name or type' },
      combination: { type: 'string', description: 'Combination by id or name (instead of case)' },
      envelope: { type: 'boolean', description: 'Each value with its combination' },
      line: { type: 'object', description: 'On the one plate named in plates', properties: { from: POINT, to: POINT, quantity: { type: 'string', enum: [...PLATE_QUANTITIES, 'w'] }, points: { type: 'integer', description: '2 to 201. Default 21' } }, required: ['from', 'to', 'quantity'] },
      mesh_error: { type: 'boolean', description: 'Default false' },
    },
  },
  annotations: { readOnlyHint: true },
  run: async (args, ws) => {
    const m = ws.use(args.model);
    if (!hasPlates()) throw new ToolRefusal('The model has no plates.', 'edit_plates adds them; member_results reads members.');
    const regions = plateRegions();
    const asked = (args.plates as string[] | undefined)?.map((key) => regionNamed(key, regions)) ?? regions;
    const plates = asked.slice(0, MAX_PLATES);
    await ws.solved(m);
    let sets: PlateResultSet[];
    if (args.envelope === true) {
      if (args.case !== undefined || args.combination !== undefined) throw new ToolRefusal('Give envelope or a case or combination, not both.');
      if (args.line) throw new ToolRefusal('A line is read in one case or combination.', 'Name it instead of envelope.');
      sets = [...resultsStore.perCombo3D].map(([id, r]) => ({ scope: { kind: 'combo' as const, id }, name: modelStore.combinations.find((c) => c.id === id)?.name ?? String(id), result: r as AnalysisResults3D })).filter((s) => validityOf(s.result).valid);
      if (!sets.length) throw new ToolRefusal('The model has no combination with a valid result: an envelope is taken over combinations.', 'set_combinations makes them.');
    } else {
      const scope = scopeOf(args, m.selfWeight);
      const result = resultsFor(scope);
      if (!result || (scope.kind === 'case' && !loadedCases(m.selfWeight).includes(scope.id))) throw new ToolRefusal(noResult(scope));
      sets = [{ scope, name: scopeName(scope), result }];
    }
    const one = sets.length === 1 && args.envelope !== true ? sets[0]! : null;
    const line = args.line as { from: { x: number; y: number; z: number }; to: { x: number; y: number; z: number }; quantity: PlateQuantity | 'w'; points?: number } | undefined;
    if (line && plates.length !== 1) throw new ToolRefusal('Say which plate the line is on: name one in plates.');
    const points = Math.round(line?.points ?? 21);
    if (points < 2 || points > 201) throw new ToolRefusal('line: points is from 2 to 201.');
    const read = line ? alongLine(plates[0]!, one!.result, line.quantity, [line.from.x, line.from.y, line.from.z], [line.to.x, line.to.y, line.to.z], points) : null;
    if (read?.every((x) => x.value === null)) throw new ToolRefusal('The line does not touch the plate.', 'Its two ends are points in the plane of the plate, in m.');
    return {
      data: {
        model: m.id, revision: m.revision, ...(one ? { result_of: one.name, ...validityFields(validityOf(one.result)), verification: verificationOf(one.scope) } : { envelope_of: sets.map((s) => s.name) }),
        ...selfWeightNote(m.selfWeight), sign_convention: SIGNS,
        ...(read ? { line: { plate: plates[0]!.name, quantity: line!.quantity === 'w' ? 'w_mm' : keyOf(line!.quantity), values: read, reading: 'From the average of the elements round each node; null where the line leaves the plate' } } : {}),
        plates: plates.map((p) => plateExtremes(p, sets)),
        ...(asked.length > plates.length ? { incomplete: `the first ${MAX_PLATES} of ${asked.length} plates; name the others in plates` } : {}),
        ...(args.mesh_error === true ? { mesh_error: one ? await meshError(one.result) : { status: 'not_estimated', reason: 'an envelope is not one solution: ask for one case' } } : {}),
      },
    };
  },
};

export function plateToolset(): McpTool[] {
  return [editPlatesTool, plateResults];
}
