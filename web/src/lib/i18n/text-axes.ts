/**
 * A sentence that names the model's global axes, «Bars along Y», read in the axes the project
 * chose. The key says it: every place that prints the sentence (a panel, the report, a workbook, a
 * drawing) reads the same letter, and none of them has to remember to convert it.
 *
 * A letter of a member's, a section's or a shell's own axes («Moment about local y») is not one
 * of these, and neither is one a caller already converts beside its value.
 *
 * Pure. The store that knows the axes registers itself with `setTextAxes`.
 */
type Rename = (text: string) => string;

/** The families whose letters are all the global axes, but for the keys of `OWN_AXES`. */
const FAMILIES = new Set(['rcSheets']);
/** Bending about a column's own two axes, the unknown of an inequality, and what names no axis and starts with «Z», «with» in Polish. */
const OWN_AXES = /^rcSheets\.(pm\.|foundation\.needsHint$|scopeNoteSeismic|desc$|torsion\.compatibility$|status\.warn$|wallFig\.n\.ordinary$|footSizing\.full$)/;
const KEYS = new Set([
  'course.statics.vw.err.coincident', 'course.kinematics.req.inclined',
  'course.dynamics.sdof.err.coupled',
  'loads.tr.seismic.orthogonal', 'loads.tr.seismic.derivation.vertical', 'ex.3d-cantilever-load.desc',
  'course.dynamics.ui.points.hOnly', 'course.dynamics.ui.sdof.dirX', 'course.dynamics.ui.sdof.dirZ', 'course.influence.doc.where.node.across', 'course.influence.doc.where.section.across', 'course.influence.panel.pick', 'steps.m.influenceLine.requires',
  'advHelp.influenceLine.text', 'advHelp.modal.text', 'ex.pro-rc-frame-area-loads.look', 'generator.fhint.baysX', 'generator.fhint.baysY', 'generator.field.baysX', 'generator.field.baysY',
  'loadPlan.derivation.adjacentSpansCode', 'loads.bo.seismic.note.drift', 'loads.cl.seismic.ind.preview', 'loads.cl.seismic.note.drift', 'loads.cl.seismic.preview', 'loads.pe.seismic.note.orthogonal2018',
  'surface.field.lx', 'surface.field.ly', 'surface.field.nx', 'surface.field.ny',
  'aids.directionHint', 'aids.orthoHint', 'ai.bld.outside', 'ai.site.seismicBase', 'ai.site.systems',
  'bridge.plan.x', 'bridge.plan.y', 'building.storeys.depth', 'building.storeys.width', 'building.wall.offsetHint',
  'cad.assume.inferredPanels', 'check.drop.extentX', 'check.drop.extentY',
  'config.tip.memberDims', 'float.memberDimsTip', 'fm.s1.equationsNote',
  'footing.assumption.layerEnvelope', 'footing.cadv2.scope.bottomMatModeled',
  'footing.ui.matLayerOrder.X_BELOW_Y', 'footing.ui.matLayerOrder.Y_BELOW_X',
  'instab.dof.ux', 'instab.dof.uy', 'instab.dof.uz', 'instab.dof.rx', 'instab.dof.ry', 'instab.dof.rz',
  'loadPlan.derivation.adjacentSpans', 'loads.tr.seismic.sameSystem',
  'plan.det.joint-plan.n', 'plan.det.w.crossX', 'plan.det.w.crossY', 'planDraw.directionHint', 'planRead.align.dx', 'planRead.align.dy', 'pt.ui.orderNote',
  'sfl.rib.sx', 'sfl.rib.sy', 'underlay.targetPoint',
]);

/** The four layers of a slab, bottom and top along each plan axis. */
const LAYERS = /^(design\.fbatch\.key|plan\.found|plan\.slab\.layer|slabEd\.key)\.(bottom|top)[XY]$/;

/** The seismic system along the second plan axis, in the loads of each country. */
const SYSTEM_Y = /^loads\.\w+\.seismic\.systemY$/;

/**
 * The sentences of the explained step-by-step documents that name the global axes. The document is
 * built on the model in the user's coordinates, so «R_x toward +x» changes its letters and never
 * its signs. The others speak of a member's own axes.
 */
const STEP_KEYS = new Set([
  'steps.frames.react.caption', 'steps.frames.kin.jointLoadsCaption', 'steps.trusses.reactionsCaption', 'steps.trusses.reactions.arms', 'steps.trusses.signTension',
  'steps.trusses.classify.lead', 'steps.trusses.joints.intro', 'steps.trusses.joints.cosLead', 'steps.trusses.sections.ritterLead',
  'steps.trusses.compat.signs', 'steps.trusses.compat.qWhyTruss', 'steps.trusses.compat.qWhyFrame', 'steps.trusses.compat.dir.ux', 'steps.trusses.compat.dir.uz',
  'steps.trusses.eq.sumFx', 'steps.trusses.eq.sumFz', 'steps.m.castigliano.reactionsCaption', 'steps.m.castigliano.signWhy', 'steps.m.doubleIntegration.eqF', 'steps.m.joints.help',
  'steps.deformation.signs.frame', 'steps.deformation.dir.x', 'steps.deformation.dir.z',
  'steps.cuts.intro.membersCaption', 'steps.cuts.intro.loads', 'steps.cuts.reac.unknownsCaption', 'steps.cuts.reac.eqIntro', 'steps.cuts.reac.eqFx', 'steps.cuts.reac.eqFz',
  'course.dynamics.mdof.part.caption', 'course.dynamics.common.dirX', 'course.dynamics.common.dirZ', 'course.statics.gh.legend.frame', 'course.statics.gh.legend.truss',
  'course.influence.doc.target.Rz', 'course.influence.doc.target.Rx', 'course.influence.doc.target.My', 'course.influence.doc.target.uz', 'course.influence.doc.target.ux',
  'course.influence.doc.sign.Rz', 'course.influence.doc.sign.Rx', 'course.influence.doc.sign.uz', 'course.influence.doc.sign.ux',
]);
export const isStepSentence = (key: string): boolean => STEP_KEYS.has(key);

/** The sentences that state a place of the model by its coordinate, converted once their values are in. */
const PLACE_KEYS = new Set(['ai.crane.coverage', 'ai.crane.seismicMass', 'ai.crane.seismicMassEstimated', 'cad.assume.baseFixed', 'cad.assume.basePinned', 'drawing.cap.horizontalSection']);
export const statesPlaces = (key: string): boolean => PLACE_KEYS.has(key);

export const readsInProjectAxes = (key: string): boolean => KEYS.has(key) || LAYERS.test(key) || SYSTEM_Y.test(key) || (FAMILIES.has(key.slice(0, key.indexOf('.'))) && !OWN_AXES.test(key));

let turned = (): boolean => false;
let rename: Rename | null = null;
let renameStep: Rename | null = null;
let renamePlaces: Rename | null = null;
/** `axesTurned`: whether the axes are other than the model's. While they are not, no text is looked at. */
export function setTextAxes(axesTurned: () => boolean, f: Rename, step: Rename, places: Rename): void { turned = axesTurned; rename = f; renameStep = step; renamePlaces = places; }

export const placesInProjectAxes = (key: string, filled: string): string => (renamePlaces && turned() && PLACE_KEYS.has(key) ? renamePlaces(filled) : filled);

/** The sentence between its `{values}`, whose names are not text. */
export function inProjectAxes(key: string, text: string): string {
  if (!turned() || typeof key !== 'string') return text;
  if (PLACE_KEYS.has(key)) return text.includes('{') ? text : placesInProjectAxes(key, text);
  const f = STEP_KEYS.has(key) ? renameStep : readsInProjectAxes(key) ? rename : null;
  return f ? text.split(/(\{\w+\})/).map((part, i) => (i % 2 ? part : f(part))).join('') : text;
}
