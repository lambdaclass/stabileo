import { is3DWorkspace } from '../../utils/workspace';
import { isDrawPlane } from '../../geometry/plane-projection';
import { twoD } from '../../axes/display';
import { COMPARE_TOOL, parseCompare, type CompareSpec } from './compare';
import { selectionSection } from '../selection-prompt';
import type { ConversationMessage, ModelContext, SolverDiagnosticMsg } from '../client';
import { gravityLabel, signedLabel, userAxisAlong, planeSigns, type AxesFrame } from '../../axes/frame';
import { type BuildAction, MAX_CREATE_MODEL_ENTRIES, isEdit, isPlainObject, parseAction, parseActionResponse, validateAction } from './actions';
import { applyRepeat, parseRepeat } from './repeat';
import { applyEdit, restateEnds } from './edit-executor';
import { applyModelEdit } from './edit-model';
import { editSummary } from './edit-summary';
import { generatedSummary, parseParametric, type GeneratedSpec } from './parametric';
import { siteActions } from './parametric-tools';
import { ASK_TOOL, parseAsk, type AskSpec } from './ask';
import { CHOOSE_SCOPE_TOOL, parseScope, type ScopeSpec } from './choose-scope';
import { APP_TOOL, appToolPrompt, parseAppCall, type AppCall, type AppCommandDoc } from './app-tool';
import { executeAction } from './generators';
import {
  AiActionError, MAX_LIST_LEN, MAX_MESSAGES, checkListLen, checkText, localeVoice, promptLabel, promptLine, sanitizeLocale,
} from './limits';
import { type AnalysisMode, CREATE_BUILDING_TOOL, CREATE_BUILDING_ON_PLAN_TOOL, isSpaceProtocol, promptText } from './registry';
import { PLANE_PROTOCOL } from './protocol';
import { floatingSnapshotNodes, validateSnapshot } from './validate-snapshot';
import { modelSummary } from './model-summary';
import { projectSummary } from './project-summary';
import { asU64 } from './snapshot-json';
import { defaultMaterial, lookupSection } from './sections';
import { sectionToJson } from './builder';
import { concreteSectionNamed } from '../../data/common-concrete-sections';
import { MATERIAL_KEYS, materialFields, refuseUnknown } from './changes/define-material';
import { sectionKeys } from './changes/define-section';
import { MATERIAL, SECTION } from './changes/fields';
import { fitMaterials, projectSteel, Refs } from './changes/refs';
import { i18n, t, tp } from '../../i18n';
import { supportTypeShown } from '../../axes/user-names';
import type { LlmImage } from '../providers/types';
import { floorPlanGuidance } from '../prompts';
import { buildingSummary, parseBuildingSpec, type BuildingSpec } from '../../pro/ai-building/spec';
import { parsePlanBuildingSpec, planBuildingSummary, type PlanBuildingSpec } from '../../pro/ai-building/plan-spec';
import { CREATE_BRIDGE_TOOL, bridgeSummary, parseBridge } from './bridge-tool';
import type { BridgeSpec } from '../../bridge/spec';
import { KNOWLEDGE_BRIEF_TOOL, parseBrief, type KnowledgeBrief } from '../knowledge/brief';
import { CREATE_SYSTEM_TOOL } from '../knowledge/system-tool';
import { parseSystemSpec, type SystemSpec } from '../knowledge/system-spec';
import { systemSpecSummary } from '../knowledge/system-summary';
import { predimensionBuilding } from '../knowledge/building-sizes';
import { predimensionPlanBuilding } from '../knowledge/plan-sizes';
import { concreteRules } from '../knowledge/project-basis';
import { projectAids, type ProjectAids } from '../project-aids';
import { parseFloorBrief, type FloorBrief } from '../knowledge/floors/brief';
import { said, userUnitsSection } from '../said-units';

export type ToolOutcome =
  | { kind: 'snapshot'; snapshot: Record<string, unknown>; message: string; changeSummary?: string }
  | { kind: 'building'; spec: BuildingSpec | PlanBuildingSpec; message: string; changeSummary: string }
  | { kind: 'generated'; spec: GeneratedSpec; message: string; changeSummary: string }
  | { kind: 'bridge'; spec: BridgeSpec; message: string; changeSummary: string }
  | { kind: 'system'; spec: SystemSpec; message: string; changeSummary: string }
  | { kind: 'brief'; brief: KnowledgeBrief; message: string }
  | { kind: 'floors'; brief: FloorBrief; message: string }
  | { kind: 'ask'; ask: AskSpec; message: string }
  | { kind: 'scope'; scope: ScopeSpec; message: string }
  | { kind: 'compare'; compare: CompareSpec; message: string }
  | { kind: 'app'; call: AppCall; message: string }
  | { kind: 'refusal'; message: string }
  | { kind: 'text'; message: string };

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
  images?: LlmImage[];
}

export const MAX_CONVERSATION_IMAGES = 8;

const VERTICAL_AXIS_3D = 'z';
const DEFAULT_HORIZONTAL_PLANE_3D = 'XY';
const GRAVITY_DIRECTION_3D = [0, 0, -1];

const debugF64 = (v: number): string => (Number.isInteger(v) && Math.abs(v) < 1e16 ? `${v}.0` : String(v));
const debugList = (vs: number[]): string => `[${vs.map(debugF64).join(', ')}]`;

export function validateBuildRequest(
  description: string,
  mode: string,
  history?: ConversationMessage[],
  diagnostics?: SolverDiagnosticMsg[],
  ctx?: ModelContext,
): void {
  checkText('description', description);
  if (!(['2d', '3d'] as const).includes(mode as AnalysisMode)) {
    throw new AiActionError(`analysisMode must be "2d" or "3d", got ${JSON.stringify(promptLabel(mode))}`);
  }
  if (history) {
    checkListLen('messages', history.length, MAX_MESSAGES);
    for (const m of history) checkText('messages[].content', m.content);
  }
  if (diagnostics) {
    checkListLen('solverDiagnostics', diagnostics.length, MAX_MESSAGES);
    for (const d of diagnostics) checkText('solverDiagnostics[].message', d.message);
  }
  if (ctx) {
    checkListLen('modelContext.sections', ctx.sections.length, MAX_LIST_LEN);
    checkListLen('modelContext.materials', ctx.materials.length, MAX_LIST_LEN);
    checkListLen('modelContext.supportTypes', ctx.supportTypes.length, MAX_LIST_LEN);
    checkListLen('modelContext.elementTypes', ctx.elementTypes.length, MAX_LIST_LEN);
    checkListLen('modelContext.floorHeights', ctx.floorHeights.length, MAX_LIST_LEN);
    checkListLen('modelContext.bayWidths', ctx.bayWidths.length, MAX_LIST_LEN);
  }
}

export function buildConversation(
  description: string,
  history?: ConversationMessage[],
  diagnostics?: SolverDiagnosticMsg[],
  images?: LlmImage[],
): ChatTurn[] {
  const turns: ChatTurn[] = [];
  for (const msg of history ?? []) {
    const role = msg.role === 'assistant' || (msg.role as string) === 'ai' ? 'assistant' : 'user';
    turns.push({ role, content: msg.content, ...(role === 'user' && msg.images?.length ? { images: msg.images.map(plainImage) } : {}) });
  }
  if (diagnostics && diagnostics.length > 0) {
    const lines = diagnostics.map((d) => `- [${promptLabel(d.severity)}] ${promptLabel(d.code)}: ${promptLine(d.message)}`);
    turns.push({
      role: 'user',
      content: `The solver found these issues with your model:\n${lines.join('\n')}\n\n${SOLVER_FIX}`,
    });
  }
  turns.push({ role: 'user', content: description, ...(images?.length ? { images: images.map(plainImage) } : {}) });
  return keepNewestImages(turns, MAX_CONVERSATION_IMAGES);
}

export const SOLVER_FIX = 'Fix them on the current model: change only what is involved with edit_model or another edit tool, or, when the model came from a generator, call that generator again with corrected parameters. Never write the whole model again with create_model.';

const plainImage = (img: LlmImage): LlmImage => ({ mediaType: img.mediaType, data: img.data });

/** The newest images kept, up to `max`; an older turn that loses its images says so in its text. */
function keepNewestImages(turns: ChatTurn[], max: number): ChatTurn[] {
  let room = max;
  return turns.slice().reverse().map((turn) => {
    if (!turn.images?.length) return turn;
    const kept = turn.images.slice(0, Math.max(0, room));
    room -= kept.length;
    if (kept.length === turn.images.length) return turn;
    const dropped = turn.images.length - kept.length;
    const note = `[${dropped} image(s) attached to this message earlier are not sent again]`;
    return { role: turn.role, content: `${turn.content}\n${note}`, ...(kept.length ? { images: kept } : {}) };
  }).reverse();
}

function contextSection(c: ModelContext): string {
  const sections = c.sections.map((s) => promptLabel(s.name));
  const supportTypes = c.supportTypes.map((s) => promptLabel(s));
  const b = c.bounds;
  const yBounds = b.yMin !== undefined && b.yMax !== undefined ? `, Y (depth) [${b.yMin}, ${b.yMax}]` : '';
  const verticalAxis = (c.verticalAxis as string) === 'y' ? 'y' : VERTICAL_AXIS_3D;
  return `

The user has an existing model on canvas:
- ${c.nodeCount} nodes, ${c.elementCount} elements, ${c.supportCount} supports, ${c.loadCount} loads
- Bounds: X [${b.xMin}, ${b.xMax}]${yBounds}, Z (vertical) [${b.zMin}, ${b.zMax}]
- 3D contract: vertical axis = ${verticalAxis}, horizontal plane = ${DEFAULT_HORIZONTAL_PLANE_3D}, gravity = ${debugList(GRAVITY_DIRECTION_3D)}
- Sections: ${sections.join(', ')}
- Support types: ${supportTypes.join(', ')}
- Floor heights: ${debugList(c.floorHeights)}
- Bay widths: ${debugList(c.bayWidths)}

You can EDIT the existing model (add_bay, add_story, change_section, etc.) or CREATE a completely new one, which takes its place.
Prefer edit tools when the user says "add", "change", "make it taller", "more bays", etc.
For any other change to part of the model (an overhead crane, bracing, members to move, swap or take out), use edit_model with only what changes: pick what to change with where (by section, material, part, orientation and coordinates, or by the model's own ids) and give new members their end coordinates, which join them to the structure where they land; never write the whole model again with create_model to change part of it.
Use create tools when the user wants something entirely different.${c.selection ? selectionSection(c.selection) : ''}${c.resultsDigest ? `\n\n## The model's last results\n${c.resultsDigest}` : ''}`;
}

/**
 * Past this the model goes as a summary, edited with filters and coordinates: the whole JSON of a
 * mid-size building is tens of thousands of tokens on every request of the conversation.
 */
export const MAX_SNAPSHOT_PROMPT_BYTES = 48 * 1024;

function snapshotSection(snapshot: Record<string, unknown>): string {
  const { nodes, elements, materials, sections, supports, loads } = snapshot;
  const more = Object.fromEntries(['plates', 'quads', 'constraints', 'connectors', 'footings'].flatMap((k) => (Array.isArray(snapshot[k]) && (snapshot[k] as unknown[]).length ? [[k, snapshot[k]]] : [])));
  const json = JSON.stringify({ nodes, elements, materials, sections, supports, loads, ...more });
  const model = new TextEncoder().encode(json).length > MAX_SNAPSHOT_PROMPT_BYTES
    ? modelSummary(snapshot)
    : `\n\n## Current model (JSON, entries are [id, data])\nUse these IDs for edits; never invent one.\n${json}`;
  return model + projectSummary(snapshot);
}

export function userAxesSection(f: AxesFrame, mode: string, inModelAxes = 'Tools, JSON and the current model below'): string {
  if (f.identity) return '';
  const name = (k: 0 | 1 | 2) => signedLabel(userAxisAlong(f, k));
  const p = planeSigns(f);
  const signed = (sign: number, axis: string) => `${sign === 1 ? '+' : '−'}${axis}`;
  const convention = is3DWorkspace(mode)
    ? `Model +X is the user's ${name(0)}, model +Y is the user's ${name(1)}, model +Z (up) is the user's ${name(2)}; gravity is the user's ${gravityLabel(f)}. The frame is ${f.det === 1 ? 'right' : 'left'}-handed: moments and rotations convert like the axis they turn about${f.det === 1 ? '' : ', times −1'}.`
    : `The 2D model uses a plane: model x → ${signed(p.sx, p.h)}, model z → ${signed(p.sz, p.v)}. Coordinates and force components follow those plane axes; model My and in-plane rotation → ${signed(p.sr, p.n)}. Use this in-plane moment and rotation sign for loads and results. Gravity is the user's ${gravityLabel(f)}.`;
  return `

## The user's axes
The user works with their own global axes. ${convention}
- ${inModelAxes} stay in MODEL axes, exactly as the rules say.
- When you write to the user, name axes, coordinates, loads, reactions and directions in THE USER'S axes.
- A load case or combination whose name carries an axis has the model's axis in the tools and the user's axis on their screen. Convert that letter both ways.
- When the user gives coordinates, loads or directions, read them in their axes and convert them to model axes before calling a tool.`;
}

export function buildSystemPrompt(locale: string, mode: string, ctx?: ModelContext, snapshot?: Record<string, unknown>, axes?: AxesFrame, pro = false, aids: ProjectAids = projectAids()): string {
  const parts = buildPromptParts(locale, mode, ctx, snapshot, axes, pro, aids);
  return parts.system + parts.context;
}

/**
 * The prompt in two parts: the system prompt, the same on every request of a session and so
 * cached, and the context of this request (the model on the canvas), which changes with each one.
 */
export function buildPromptParts(locale: string, mode: string, ctx?: ModelContext, snapshot?: Record<string, unknown>, axes?: AxesFrame, pro = false, aids: ProjectAids = projectAids(), commands: readonly AppCommandDoc[] = []): { system: string; context: string } {
  const safeLocale = sanitizeLocale(locale);
  const capabilities = promptText(mode);
  const fixed = (axes ? userAxesSection(axes, mode) : '') + userUnitsSection(aids.units ?? 'SI') + (pro && is3DWorkspace(mode) ? floorPlanGuidance() : '') + (commands.length ? appToolPrompt(commands) : '');
  const context = ((ctx ? contextSection(ctx) : '') + (snapshot ? snapshotSection(snapshot) : '')).trim();
  // The site's wind and earthquake, and comparing options by sizing them, are PRO's.
  const proRules = (pro && is3DWorkspace(mode) ? `\n\n${proShedRules(aids)}` : '') + (__PUBLIC_FEATURES__.aiKnowledge && is3DWorkspace(mode) ? `\n\n${knowledgeRules(pro, aids)}` : '');
  return { system: systemText(safeLocale, capabilities + fixed, proRules, is3DWorkspace(mode)), context: context ? `\n\n${context}` : '' };
}

const knowledgeRules = (pro: boolean, aids: ProjectAids) => `${pro ? 'For a steel shed, warehouse or roof truss, call knowledge_brief with what the request says instead of create_shed or create_roof_truss: the app builds, sizes and compares the options from the solutions computed ahead, and the person chooses how to go on. Call create_shed or create_roof_truss directly only when they ask to skip that, or for a shed on reinforced concrete columns (columns: {kind: "concrete"}), which knowledge_brief does not have. ' : ''}${__PUBLIC_FEATURES__.aiFloors && pro ? 'For a new concrete building, cast in place or precast, given only by its spans and storeys, call knowledge_brief with kind "building": the app proposes its floors. With a plan, walls, stairs, sizes or a floor already chosen, use create_building. ' : ''}To combine systems (a shed with a mezzanine, a roof of several spans, a special sector) or to change a structure placed with create_system, use create_system, with the same id to change it: what the person drew by hand stays.${pro ? `\n\n${designKnowledge(aids)}` : ''}`;

const designKnowledge = (aids: ProjectAids) => `${DESIGN_KNOWLEDGE.replace('{seismic}', aids.inpresZones ? 'Where the place is in an INPRES-CIRSOC 103 zone of 2 to 4 (Mendoza, San Juan, for instance): pass it as seismic_zone' : aids.site.titles.seismic ? `Where ${aids.site.titles.seismic} asks at the place for ductile frames or walls: pass seismic_design: true` : 'Where the ground shakes')}`;

const DESIGN_KNOWLEDGE = 'What the structural library advises (experimental; the app reviews a building\'s draft against it and lists what it advises against; where it differs from other sizes in these instructions, it prevails):\n- Concrete columns 6 to 10 m apart. Past about 10 m a floor of beams and slabs stops being economic: a flat slab (4 to 13 m), a post-tensioned one (6 to 13 m) or band beams (8 to 10 m).\n- Columns at least 0.25 m, and of the clear height over 10 inside, over 9 on an edge and over 8 at a corner, so their slenderness needs no check; one section on every storey up to about 8; each column standing on the one below or on a wall, a transfer beam being the exception.\n- Beams at least span/14 deep (span/11 simply supported) and 0.20 m wide.\n- One-way solid slabs under masonry partitions at least span/19 continuous, span/14 simply supported; two-way about the short span/40, at least 0.12 m.\n- Concrete walls, when there are any, in at least two lines per direction near the perimeter and continuous down to the foundation, never all on one line, and no slenderer than clear height/20; a ground storey much taller than the rest is soft.\n- Expansion joints every 25 to 50 m in a cast-in-place concrete building.\n- {seismic}; columns at least 0.30 m, beams at least 0.25 m wide with their span within 25 widths, and concrete walls continuous from the foundation in both directions where the plan allows them, else frames designed as ductile.\n- A shed up to about 16 m of span is a solid-web portal frame; from 16 to 30 m compare it with trusses, which weigh 15 to 25 % less from about 25 m. A truss\'s usual depth in the books is span/15; the lightest the app computes, span/7 to span/9.\n- On a plan, pass predimension: true unless the person gave the sizes: the app sizes each beam line with one depth and width (dropping it only along a long run where it pays), each slab panel by its spans and continuity, two-way only when it rests on four sides with the long side up to twice the short, and each column by the floors and area it carries.';

const siteRule = (aids: ProjectAids) => `A shed's place is decisive too: it sets ${siteActions(aids)} the app loads it with, by this project's codes. When a shed is asked for without saying where it stands, ask where among the questions (the free answer takes any town), and once it is known pass it as create_shed's site with each value read off those codes for that place. If the person leaves the choice to you, build without site rather than invent a place. The app loads a shed with no other action and by no other code: never say the model carries one that is not in this list.`;

const CRANE_AND_COMPARE_RULES = "A new shed with an overhead crane (puente grúa) is create_shed with crane. For a crane on a shed that is already on the canvas use edit_model with {do:\"add\", what:\"crane\"}: the app puts the runway on the columns, adapts them as columns says and writes the crane's loads, and the rest of the shed stays; never write the runway beams or brackets one by one. If the rail or hook height or the capacity is not given, ask them among the questions. Up to about 10 t a bracket on solid columns; above it latticed columns, whose inner chord is the crane leg.\n\nWhen the person asks which option is better, lighter or cheaper, compare them with compare_shed_options: the app builds, sizes and weighs each one, which no rule of thumb does.";

const proShedRules = (aids: ProjectAids) => `${siteRule(aids)}\n\n${CRANE_AND_COMPARE_RULES}`;

/** The person asked the app: whatever the app can do is done by the assistant, never handed back. */
export const NEVER_BY_HAND = `You can do anything the app can do to a model: define any section (steel profile, concrete, timber, composite, drawn from its outline) and any material, make a section vary along its member (tapered solid-web rafters and columns, haunches, rolled profiles in steps), and add, change or take out nodes, members, slabs, walls, supports, loads, load cases, combinations, links and groups. So never tell the person to create, define, draw, select or change something themselves, and never ask them for the name of a section or material before using it: do it with your tools, with a usual size when they gave none (say which and why, and that they can ask for another). When they ask for a part in another material, change what is needed for it to work: latticed steel columns asked for in concrete are replaced by one concrete column each, with their loads and supports; trusses asked for as solid-web beams, constant or tapered, are replaced by one beam each, with their loads and the columns taken up to it. A clear request is done in that same answer with sound values you state, not answered with questions about them. A tapered member is analysed as it is, and the steel sheet checks only members of constant section: say so in one sentence when you make one, and that you can also make it in steps, which that sheet does check. If a tool refuses, read its message, correct the call and try again. Only when something is truly outside the app, say so in one sentence and do the nearest thing it can.`;

const SPACE_GENERATORS_RULE = "Prefer the app's own generators to writing members one by one: create_shed for any steel shed, warehouse or industrial building, create_roof_truss for a roof truss on its own, create_footbridge for a footbridge or truss bridge, create_structure for vaults, domes, space trusses, frames and grids, and in PRO create_building for concrete buildings. Their geometry, supports and bracing are tested; follow with edit_model for what they do not place.";

const PLANE_GENERATORS_RULE = "Prefer the generators listed below to writing members one by one; follow with edit_model for what they do not place. This workspace is 2D: everything lies in one vertical plane. create_roof_truss builds a roof truss on its own, pitched, flat or arched, in that plane. A shed, a footbridge, a dome or a building are space structures and their generators are not offered here: build their plane frame or truss with create_roof_truss, create_truss, create_portal_frame or create_model, or say in one sentence that the whole structure is built in the 3D workspace or in PRO. A point load on a beam goes where the person put it: p_mid at midspan, p with p_at at any other distance, p_tip only on the right end node of create_beam, where its support is, or on the free end of create_cantilever. When they gave a point load and not its place, ask where with ask_before_building; never choose it. Self-weight is the app's to work out: on create_beam and create_cantilever pass self_weight true or false only when the person says which, and never add it to q. «10 kN/m plus self-weight» is true: the weight comes on top. «10 kN/m including self-weight» is false: the load already holds it. Either way q is the number they gave. With any other tool the project keeps its setting: do not say the weight was counted or left out; they can ask you to switch it once the model is applied.";

function systemText(safeLocale: string, capabilities: string, proRules = '', space = true): string {
  return `You are a helpful assistant embedded in Stabileo, a structural analysis app.

Respond in locale: ${safeLocale}${localeVoice(safeLocale)}

When the user describes a structure they want (beam, frame, truss, building, cantilever, etc.), call the appropriate tool with sound engineering defaults for whatever has one (loads, profiles, materials, supports). Ask first, with ask_before_building, only in two cases: images, photos or plans are attached (show what you read, each value with its source, and ask what they do not show), or the request lacks a decisive datum with no standard default (a span, a height, the number of storeys or bays). At most four questions, each with options and the one you recommend. Once the person has answered, build without asking again.${proRules}

${space ? SPACE_GENERATORS_RULE : PLANE_GENERATORS_RULE} When none of them fits, use the create_model tool to build the structure directly. You can create ANY structure: bridges, towers, arches, domes, irregular frames, trusses, etc.

${NEVER_BY_HAND}

Rules for create_model:
- Use unique sequential IDs starting from 1 for each entity type
- Every element must reference valid node, section, and material IDs
- At least one support is required, but that alone does not make a model stable: restrain every rigid-body motion (in 2D a single pin still lets the frame rotate) and connect members, with their releases, so that no part is a mechanism
- Materials and sections are written as the tool describes, and the app works out their properties: a catalogued grade or profile by its name, a concrete section by its shape and sides, any other by its outline. A material may be written with its id alone: steel structures then take the project's steel and concrete ones the project's concrete
- For 2D: nodes have x, y where y = vertical (up). Nodal loads use fx/fz/my (Z-up convention). Gravity = negative fz. Downward loads use negative fz.
- For 3D: nodes have x, y, z where z = elevation (up). Gravity = negative z. Downward loads use negative fz.
- Model every member the structure needs to carry its loads to the supports, with realistic geometry: a stadium needs columns, tiers and roof trusses with diagonals; a bridge needs deck, piers and cables or trusses. A large regular structure is better made with a generator than written member by member.
- Your answer has an output limit, and a model past a few hundred members does not fit in it when written member by member. When the structure repeats (equal sectors of a radial or polygonal roof, equal bays, equal frames), write one sector or bay and copy it with repeat. Otherwise keep it within about 400 members with longer panels and only the members that carry load.
- Use realistic dimensions in meters (e.g. stadium ~60-100m wide, bridge ~30-80m span, tower ~20-50m tall)

For everything else (greetings, questions, explanations, advice, any topic), reply in plain text: the chat shows it as written, so no Markdown (no asterisks, headings or tables).

${capabilities}`;
}

function toTuples(entries: unknown[]): unknown[] {
  return entries.map((entry) => {
    if (Array.isArray(entry) && entry.length >= 2 && isPlainObject(entry[1])) return entry;
    if (isPlainObject(entry)) {
      const id = typeof entry.id === 'number' && Number.isInteger(entry.id) && entry.id >= 0 ? entry.id : 0;
      return [id, entry];
    }
    return entry;
  });
}

function maxId(tuples: unknown[]): number {
  let max = 0;
  for (const t of tuples) {
    const id = Array.isArray(t) ? t[0] : undefined;
    if (typeof id === 'number' && Number.isInteger(id) && id >= 0 && id > max) max = id;
  }
  return max;
}

const loadData = (load: unknown): Record<string, unknown> | undefined =>
  isPlainObject(load) && isPlainObject(load.data) ? load.data : undefined;

function maxLoadId(loads: unknown[]): number {
  return loads.reduce<number>((m, l) => Math.max(m, asU64(loadData(l)?.id) ?? 0), 0);
}

function withLoadIds(loads: unknown[]): unknown[] {
  let next = maxLoadId(loads) + 1;
  return loads.map((load) => {
    const data = loadData(load);
    if (!data || (data.id !== undefined && data.id !== null)) return load;
    return { ...(load as Record<string, unknown>), data: { ...data, id: next++ } };
  });
}

function assembleCreateModel(p: Extract<BuildAction, { action: 'create_model' }>['params'], aids: ProjectAids): Record<string, unknown> {
  const space = isSpaceProtocol(p.analysis_mode);
  const { nodes, elements, supports, loads } = applyRepeat(
    { nodes: toTuples(p.nodes) as never, elements: toTuples(p.elements) as never, supports: toTuples(p.supports) as never, loads: withLoadIds(p.loads ?? []) },
    parseRepeat(p.repeat, space),
    space,
    MAX_CREATE_MODEL_ENTRIES,
  );
  const { sections, materials } = definitions(p, aids);
  const snapshot = {
    analysisMode: p.analysis_mode,
    ...(space ? {} : { drawPlane2D: PLANE_PROTOCOL }),
    nodes, elements, materials, sections, supports, loads,
    nextId: {
      node: maxId(nodes) + 1,
      element: maxId(elements) + 1,
      material: maxId(materials) + 1,
      section: maxId(sections) + 1,
      support: maxId(supports) + 1,
      load: maxLoadId(loads) + 1,
    },
  };
  fitMaterials(snapshot, aids);
  snapshot.nextId.material = maxId(snapshot.materials) + 1;
  validateSnapshot(snapshot);
  return snapshot;
}

const DEFINED_BY = ['profile', 'shape', 'parts', 'properties'] as const;

const KEPT_ON_A_MATERIAL: ReadonlySet<string> = new Set([...Object.keys(MATERIAL), 'standard', 'region']);
const KEPT_ON_A_SECTION: ReadonlySet<string> = new Set(Object.keys(SECTION));

/** A material or a section read back from the model carries what the app wrote on it. Those fields say nothing new: only the ones its definition takes are read, and a field of neither kind is still refused. */
const told = (read: Record<string, unknown>, takes: readonly string[] | null, kept: ReadonlySet<string>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(read).filter(([k]) => !kept.has(k) || takes === null || takes.includes(k)));

/** The sections and materials of a new model, by the same definitions edit_model takes: a profile written with its values half remembered is the profile. */
function definitions(p: { materials: unknown[]; sections: unknown[] }, aids: ProjectAids): { sections: unknown[]; materials: unknown[] } {
  const materials = toTuples(p.materials).map((entry) => {
    if (!Array.isArray(entry) || !isPlainObject(entry[1])) return entry;
    const { id: _, ...read } = entry[1];
    if (Object.keys(read).length === 0) return [entry[0], { ...(projectSteel(aids) ?? defaultMaterial()), id: entry[0] }];
    const said = told(read, MATERIAL_KEYS, KEPT_ON_A_MATERIAL);
    if (typeof read.e !== 'number' || read.fc !== undefined || read.family !== undefined) return [entry[0], { id: entry[0], ...materialFields(said, aids) }];
    refuseUnknown(said, MATERIAL_KEYS, 'a material');
    return entry;
  });
  const refs = new Refs({ materials }, aids);
  const sections = toTuples(p.sections).map((entry) => {
    if (!Array.isArray(entry) || !isPlainObject(entry[1])) return entry;
    const { id: _, ...read } = entry[1], name = typeof read.name === 'string' ? read.name : '', defined = DEFINED_BY.some((k) => read[k] !== undefined);
    const listed = defined ? undefined : lookupSection(name);
    if (listed) return sectionToJson(entry[0] as number, listed);
    const takes = sectionKeys(read), said = told(read, takes, KEPT_ON_A_SECTION);
    if (said.rotation_deg === undefined && typeof read.rotation === 'number' && read.rotation !== 0) said.rotation_deg = read.rotation;
    const { a, iy, iz, j } = said, numbers = a !== undefined && !defined && !concreteSectionNamed(name);
    if (!numbers) return [entry[0], { id: entry[0], ...refs.defineSection(said) }];
    if (takes) refuseUnknown(said, takes, 'a section');
    return [entry[0], { id: entry[0], ...refs.defineSection({ name, properties: { a, iy, iz, j }, ...(said.rotation_deg !== undefined ? { rotation_deg: said.rotation_deg } : {}) }) }];
  });
  return { sections, materials };
}

function sectionsById(snap: Record<string, unknown>): Map<unknown, { name?: unknown; shape?: unknown; h?: unknown }> {
  const out = new Map<unknown, { name?: unknown; shape?: unknown; h?: unknown }>();
  for (const e of Array.isArray(snap.sections) ? snap.sections : []) if (Array.isArray(e) && isPlainObject(e[1])) out.set(e[0], e[1] as never);
  return out;
}

/** Members whose section changed shape in the edit get their declared welded ends read for the new one. */
function restateShapeChanges(edited: Record<string, unknown>, current: Record<string, unknown>): void {
  const now = sectionsById(edited), was = sectionsById(current);
  const before = new Map<unknown, unknown>();
  for (const e of Array.isArray(current.elements) ? current.elements : []) if (Array.isArray(e) && isPlainObject(e[1])) before.set(e[0], (e[1] as { sectionId?: unknown }).sectionId);
  for (const e of Array.isArray(edited.elements) ? edited.elements : []) {
    if (!Array.isArray(e) || !isPlainObject(e[1])) continue;
    const data = e[1] as Record<string, unknown>;
    const sec = now.get(data.sectionId), old = was.get(before.get(e[0]));
    if (!sec || !old || sec.shape === old.shape || typeof sec.shape !== 'string') continue;
    restateEnds(data, { shape: sec.shape, h: typeof sec.h === 'number' ? sec.h : 0 });
  }
}

/** Refuses a model the AI left with parts joined to nothing that is supported, naming their nodes, unless they were loose before it. */
function refuseNewlyLoose(snapshot: Record<string, unknown>, before?: Record<string, unknown>): Record<string, unknown> {
  const was = before ? floatingSnapshotNodes(before) : new Set<number>();
  const loose = [...floatingSnapshotNodes(snapshot)].filter((n) => !was.has(n)).sort((a, b) => a - b);
  if (loose.length === 0) return snapshot;
  const shown = loose.length > 24 ? `${loose.slice(0, 24).join(', ')}, … (${loose.length})` : loose.join(', ');
  throw new AiActionError(`nodes ${shown} are joined to no support and to nothing that reaches one, so the model would be a mechanism. A member connects only at its own end nodes: start or end the new members at existing nodes of the structure, or split the member they should meet with a node there`);
}

function checkedEdit(edited: Record<string, unknown>, current: Record<string, unknown>): Record<string, unknown> {
  validateSnapshot(edited, { existingModel: true });
  return refuseNewlyLoose(edited, current);
}

function runAction(action: BuildAction, current: Record<string, unknown> | undefined, aids: ProjectAids): { snapshot: Record<string, unknown>; summary: string } {
  if (action.action === 'create_model') {
    const snapshot = refuseNewlyLoose(assembleCreateModel(action.params, aids));
    return { snapshot, summary: tp('ai.sum.custom', { nodes: (snapshot.nodes as unknown[]).length, elements: (snapshot.elements as unknown[]).length }) };
  }
  if (isEdit(action)) {
    if (!current) throw new AiActionError('Edit actions require an existing model (send currentSnapshot)');
    if (action.action === 'edit_model') {
      const done = applyModelEdit(current, action.params, aids);
      restateShapeChanges(done.snapshot, current);
      return { snapshot: checkedEdit(done.snapshot, current), summary: editSummary(done) };
    }
    return { snapshot: checkedEdit(applyEdit(action, current, aids), current), summary: actionSummary(action) };
  }
  const snapshot = executeAction(action, aids);
  validateSnapshot(snapshot);
  return { snapshot, summary: actionSummary(action) };
}

const capitalize = (s: string): string => (s.length === 0 ? s : s[0].toUpperCase() + s.slice(1));
const applied = (v?: number): v is number => v !== undefined && v !== 0;
/** A number of a summary, with the decimal mark of the language it is read in. */
const shown = (v: number): string => v.toLocaleString(i18n.locale, { ...(v !== 0 && Math.abs(v) < 1e-4 ? { maximumSignificantDigits: 2 } : { maximumFractionDigits: 4 }), useGrouping: false });
const pointSaid = (key: string, p: number | undefined, x?: number): string[] => (applied(p) ? [tp(key, { p: shown(p), ...(x === undefined ? {} : { x: shown(x) }) })] : []);
const weightSaid = (on: boolean | undefined): string[] => (on === undefined ? [] : [t(on ? 'ai.sum.selfWeightOn' : 'ai.sum.selfWeightOff')]);
const withLoad = (text: string, q?: number, ...more: string[]): string => [text, ...(applied(q) ? [`q = ${said(q, 'kN/m', '', shown)}`] : []), ...more].join(', ');

function sectionSummary(p: Extract<BuildAction, { action: 'change_section' }>['params']): string {
  const section = p.section;
  if (p.element_ids !== undefined) return tp('ai.sum.sectionIds', { ids: p.element_ids.join(', '), section });
  if (p.element_filter === 'beam' || p.element_filter === 'beams') return tp('ai.sum.sectionBeams', { section });
  if (p.element_filter === 'column' || p.element_filter === 'columns') return tp('ai.sum.sectionColumns', { section });
  return tp('ai.sum.sectionAll', { section });
}

export function actionSummary(a: BuildAction): string {
  switch (a.action) {
    case 'create_beam': return withLoad(tp('ai.sum.beam', { span: shown(a.params.span) }), a.params.q, ...pointSaid('ai.sum.pRightEnd', a.params.p_tip), ...pointSaid('ai.sum.pMid', a.params.p_mid), ...pointSaid('ai.sum.pFromLeft', a.params.p, a.params.p_at), ...weightSaid(a.params.self_weight));
    case 'create_cantilever': return withLoad(tp('ai.sum.cantilever', { length: shown(a.params.length) }), a.params.q, ...pointSaid('ai.sum.pTip', a.params.p_tip), ...pointSaid('ai.sum.pFromFixed', a.params.p, a.params.p_at), ...weightSaid(a.params.self_weight));
    case 'create_continuous_beam': return withLoad(tp('ai.sum.continuousBeam', { spans: a.params.spans.map(shown).join(' + ') }), a.params.q);
    case 'create_portal_frame': return tp('ai.sum.portal', { width: shown(a.params.width), height: shown(a.params.height) });
    case 'create_truss': return tp('ai.sum.truss', { pattern: capitalize(a.params.pattern ?? 'pratt'), span: shown(a.params.span), height: shown(a.params.height) });
    case 'create_multi_story_frame': {
      const p = a.params;
      return tp('ai.sum.multiStory', { floors: p.n_floors, bays: p.n_bays, width: shown(p.bay_width), height: shown(p.floor_height) });
    }
    case 'create_multi_story_frame_3d': {
      const p = a.params;
      return tp('ai.sum.multiStory3d', { floors: p.n_floors, bx: p.n_bays_x, by: p.n_bays_z, width: shown(p.bay_width), height: shown(p.floor_height) });
    }
    case 'create_portal_frame_3d': return tp('ai.sum.portal3d', { width: shown(a.params.width), depth: shown(a.params.depth), height: shown(a.params.height) });
    case 'add_bay': return `${tp(a.params.side?.trim().toLowerCase() === 'left' ? 'ai.sum.addBayLeft' : 'ai.sum.addBayRight', { width: shown(a.params.width) })}. ${t('ai.sum.newMembersUnloaded')}`;
    case 'add_story': return `${tp('ai.sum.addStory', { height: shown(a.params.height) })}. ${t('ai.sum.newMembersUnloaded')}`;
    case 'change_section': return sectionSummary(a.params);
    case 'set_all_supports': return tp('ai.sum.supports', { type: supportTypeShown(String(a.params.support_type), false) });
    case 'set_all_beam_loads': return tp('ai.sum.beamLoads', { q: shown(a.params.q) });
    case 'add_lateral_loads': return `${tp('ai.sum.lateral', { h: twoD.x(a.params.h) })} (${twoD.horizontal})`;
    case 'add_distributed_load': return tp('ai.sum.distLoad', { q: shown(a.params.q), id: a.params.element_id });
    case 'add_nodal_load': return tp('ai.sum.nodalLoad', { id: a.params.node_id });
    case 'delete_element': return tp('ai.sum.deleteElement', { id: a.params.element_id });
    case 'delete_load': return tp('ai.sum.deleteLoad', { id: a.params.load_id });
    case 'create_model': return tp('ai.sum.custom', { nodes: a.params.nodes.length, elements: a.params.elements.length });
    case 'edit_model':
    case 'unsupported': return '';
  }
}

function outcomeFromAction(action: BuildAction, interpretation: string, current: Record<string, unknown> | undefined, preferSummary: boolean, aids: ProjectAids): ToolOutcome {
  if (action.action === 'unsupported') return { kind: 'refusal', message: interpretation };
  validateAction(action);
  const { snapshot, summary } = runAction(action, current, aids);
  return {
    kind: 'snapshot',
    snapshot,
    message: preferSummary && interpretation === '' ? summary : interpretation,
    changeSummary: summary,
  };
}

export function outcomeFromToolCall(name: string, input: unknown, currentSnapshot?: Record<string, unknown>, pro = false, aids: ProjectAids = projectAids(), commands: readonly AppCommandDoc[] = []): ToolOutcome | null {
  let interpretation = '';
  let params: unknown = input;
  if (isPlainObject(input)) {
    const { interpretation: interp, ...rest } = input;
    if (typeof interp === 'string') interpretation = interp;
    params = rest;
  }
  if (name === ASK_TOOL) return { kind: 'ask', ask: parseAsk(params), message: interpretation };
  if (name === CHOOSE_SCOPE_TOOL && currentSnapshot) return { kind: 'scope', scope: parseScope(params), message: interpretation };
  if (name === APP_TOOL && commands.length) return { kind: 'app', call: parseAppCall(params, commands), message: interpretation };
  if (name === COMPARE_TOOL) return { kind: 'compare', compare: parseCompare(params, { aids }), message: interpretation };
  const parametric = parseParametric(name, params, { aids });
  if (parametric) {
    const summary = generatedSummary(parametric.spec, parametric.topology);
    return { kind: 'generated', spec: parametric.spec, message: interpretation || summary, changeSummary: summary };
  }
  if (__PUBLIC_FEATURES__.aiFloors && name === KNOWLEDGE_BRIEF_TOOL && pro && isPlainObject(params) && params.kind === 'building') return { kind: 'floors', brief: parseFloorBrief(params), message: interpretation };
  if (__PUBLIC_FEATURES__.aiKnowledge && name === KNOWLEDGE_BRIEF_TOOL && pro) return { kind: 'brief', brief: parseBrief(params, aids), message: interpretation };
  if (__PUBLIC_FEATURES__.aiKnowledge && name === CREATE_SYSTEM_TOOL) {
    const spec = parseSystemSpec(params);
    const summary = systemSpecSummary(spec);
    return { kind: 'system', spec, message: interpretation || summary, changeSummary: summary };
  }
  if (name === CREATE_BRIDGE_TOOL && pro) {
    const spec = parseBridge(params, aids.bridgeCode);
    const summary = bridgeSummary(spec);
    return { kind: 'bridge', spec, message: interpretation || summary, changeSummary: summary };
  }
  if (name === CREATE_BUILDING_ON_PLAN_TOOL) {
    if (!pro) throw new AiActionError(t('ai.bld.onlyPro'));
    const { predimension, ...asWritten } = isPlainObject(params) ? params : { predimension: undefined };
    const parsed = parsePlanBuildingSpec(__PUBLIC_FEATURES__.aiKnowledge && isPlainObject(params) ? asWritten : params);
    const asked = __PUBLIC_FEATURES__.aiKnowledge && predimension === true;
    const rules = asked ? concreteRules() : null;
    const sizing = rules ? predimensionPlanBuilding(parsed, { code: rules.code }) : null;
    const spec = sizing?.spec ?? parsed;
    // A slab whose supports do not say how it carries keeps the thickness it was given, and the summary says so.
    const summary = planBuildingSummary(spec)
      + (sizing?.unsized.length ? ` ${tp('ai.bld.slabsUnsized', { n: sizing.unsized.length })}` : '')
      + (rules?.note ? ` ${tp(rules.note.key, rules.note.params as never)}` : '');
    return { kind: 'building', spec, message: interpretation || summary, changeSummary: summary };
  }
  if (name === CREATE_BUILDING_TOOL) {
    if (!pro) throw new AiActionError(t('ai.bld.onlyPro'));
    const { predimension, ...sizedByRules } = isPlainObject(params) ? params : { predimension: undefined };
    const spec = parseBuildingSpec(__PUBLIC_FEATURES__.aiKnowledge && isPlainObject(params) ? sizedByRules : params);
    let note = '';
    if (__PUBLIC_FEATURES__.aiKnowledge && predimension === true) {
      const rules = concreteRules();
      const sized = predimensionBuilding(spec, rules.code);
      Object.assign(spec, { column: sized.column, beam: sized.beam, slabThickness: sized.slabThickness });
      if (rules.note) note = ` ${tp(rules.note.key, rules.note.params as never)}`;
    }
    const summary = buildingSummary(spec) + note;
    return { kind: 'building', spec, message: interpretation || summary, changeSummary: summary };
  }
  const action = parseAction(name, params);
  if (!action) return null;
  return outcomeFromAction(action, interpretation, currentSnapshot, true, aids);
}

function stripFences(content: string): string {
  if (!content.startsWith('```')) return content;
  let s = content;
  while (s.startsWith('```json')) s = s.slice(7);
  while (s.startsWith('```')) s = s.slice(3);
  while (s.endsWith('```')) s = s.slice(0, -3);
  return s.trim();
}

function tryJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return undefined;
  }
}

/** Whether an answer written as text is an action or a whole model for the app to run, and not words. */
export function textAsksToRun(text: string): boolean {
  const parsed = tryJson(stripFences(text.trim()));
  return isPlainObject(parsed) && ('action' in parsed || 'snapshot' in parsed);
}

/**
 * An answer written as text, run when it is an action or a whole model in JSON. `permit` is told
 * the tool that does the same before anything runs, and throws when the request did not offer it:
 * what a tool call may not do, text may not do either.
 */
export function outcomeFromText(text: string, currentSnapshot?: Record<string, unknown>, permit: (tool: string) => void = () => {}): ToolOutcome {
  const raw = text.trim();
  const parsed = tryJson(stripFences(raw));

  const actionResp = parseActionResponse(parsed);
  if (actionResp) {
    if (actionResp.action.action !== 'unsupported') permit(actionResp.action.action);
    return outcomeFromAction(actionResp.action, actionResp.interpretation, currentSnapshot, false, projectAids());
  }

  if (isPlainObject(parsed) && 'snapshot' in parsed && typeof parsed.interpretation === 'string') {
    const snapshot = parsed.snapshot;
    if (isPlainObject(snapshot) && 'nodes' in snapshot && 'elements' in snapshot) {
      permit('create_model');
      const { sections, materials } = snapshot;
      const defined = Array.isArray(sections) && Array.isArray(materials) ? { ...snapshot, ...definitions({ sections, materials }, projectAids()) } : snapshot;
      validateSnapshot(defined);
      const placed = isSpaceProtocol(defined.analysisMode) || isDrawPlane(defined.drawPlane2D) ? defined : { ...defined, drawPlane2D: PLANE_PROTOCOL };
      return { kind: 'snapshot', snapshot: placed, message: parsed.interpretation };
    }
  }

  return { kind: 'text', message: raw };
}
