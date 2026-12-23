<script lang="ts">
  /**
   * The joint studies of the project over the whole window: the studies as tabs; on the left how
   * the joint is made (each connection with its plates, bolts and welds, the members and the
   * steel); in the middle the joint drawn large, with the parts of what is being edited picked
   * out; on the right the forces it is analysed for and what the analysis answers. The panes are
   * resized by the bars between them, and the drawing takes the whole area when asked to.
   */
  import { t, tp } from '../../../lib/i18n';
  import { modelStore, resultsStore, uiStore } from '../../../lib/store';
  import { jointStudies } from '../../../lib/store/joint-studies.svelte';
  import { jointView } from '../../../lib/store/joint-view.svelte';
  import { jointSizing } from '../../../lib/store/joint-sizing.svelte';
  import JointSizing from './JointSizing.svelte';
  import JointProjectSizing from './JointProjectSizing.svelte';
  import { JOINT_QUALITIES, type JointQuality, type JointStudy } from '../../../lib/joint-study/study';
  import { carrierOf, defaultConnection, heldBy, type Connection } from '../../../lib/joint-study/connections';
  import { connectionParts } from '../../../lib/joint-study/focus';
  import { explainFailure, governingCase, jointBadge, jointRunShare } from '../../../lib/joint-study/run';
  import { isWhole } from '../../../lib/joint-study/verification';
  import { partLabel } from '../../../lib/connection/fe/labels';
  import { carriersOf, fitConnection, settleChords } from '../../../lib/joint-study/propose';
  import { jointFeJson } from '../../../lib/connection/fe/kernel';
  import { JOINT_FE_UNITS, fieldsOf, deformationScale, fieldRange, type JointFeField, type JointResultView } from '../../../lib/three/joint-fe-meshes';
  import type { FeCaseResult, FePlateInput } from '../../../lib/connection/fe/types';
  import StudyWorkspace from '../fe-studies/StudyWorkspace.svelte';
  import SplitPane from '../fe-studies/SplitPane.svelte';
  import StudyProgress from '../fe-studies/StudyProgress.svelte';
  import JointFeViewer from '../connections/JointFeViewer.svelte';
  import ConnectionCard from './ConnectionCard.svelte';
  import MembersEditor from './MembersEditor.svelte';
  import ForcesEditor from './ForcesEditor.svelte';
  import JointResults from './JointResults.svelte';
  import JointStart from './JointStart.svelte';
  import NumberField from './NumberField.svelte';
  import JointReportDialog from './JointReportDialog.svelte';
  import JointStability from './JointStability.svelte';
  import JointEvidence from './JointEvidence.svelte';
  import OperationsEditor from './OperationsEditor.svelte';
  import { placed, trimBetween, type Operation, type Pick } from '../../../lib/joint-study/operations';
  import { stiffnessCandidates as measurable } from '../../../lib/joint-study/stiffness';
  import { jointSize } from '../../../lib/three/joint-fe-loads';
  import { modeResult } from '../../../lib/joint-study/report/stability';

  let { onclose }: { onclose: () => void } = $props();

  let field = $state<JointFeField>('stress');
  $effect(() => { if (!fieldsOf(active?.analysis).includes(field)) field = 'stress'; });
  let deformation = $state<'none' | 'true' | 'auto'>('auto');
  let mesh = $state(true);
  let showLoads = $state(true);
  let forcesCase = $state<string | null>(null);
  let picked = $state<string | null>(null);
  let wide = $state(false);
  let side = $state<'forces' | 'results' | 'stability' | 'design'>('forces');
  const sizingRun = $derived(study ? jointSizing.of(study.id) : null);
  let sizingAll = $state(false);
  const size = () => { if (!study) return; side = 'design'; void jointSizing.size(study.id); };
  let mode = $state<{ caseId: string; mode: number } | null>(null);
  let focus = $state<((id: string) => boolean) | null>(null);
  let reporting = $state(false);
  /** The operation waiting for a click on the view to be placed. */
  let placing = $state<number | null>(null);
  /** The first point of a trim being placed, on the plate it cuts. */
  let anchor = $state<Pick | null>(null);
  const placeOn = (id: number | null) => { placing = id; anchor = null; };
  function placeAt(hit: Pick) {
    const op = study?.operations?.find((o) => o.id === placing);
    if (!study || !op || !geometry) { placeOn(null); return; }
    const first = op.kind === 'trim' ? anchor : null;
    const change = first ? trimBetween(first, hit, geometry) : placed(op, hit, geometry, study.members, study.origin);
    if (!change) {
      uiStore.toast(t(first ? 'jointStudy.operation.place.samePlate' : op.kind === 'trim' ? 'jointStudy.operation.place.wrongTrim' : op.kind === 'opening' ? 'jointStudy.operation.place.wrongPlate' : 'jointStudy.operation.place.wrongMember'), 'error');
      return;
    }
    if (op.kind === 'trim' && !first) { anchor = hit; return; }
    update({ operations: (study.operations ?? []).map((o) => (o.id === op.id ? ({ ...o, ...change } as Operation) : o)) });
    placeOn(null);
  }
  function keep(v: { from: [number, number, number]; target: [number, number, number]; span: number }) {
    if (!study) return;
    const n = (study.gallery?.length ?? 0) + 1;
    jointStudies.addShot(study.id, { caption: active ? tp('jointReport.shot.result', { n, field: t(`jointFe.field.${field}`) }) : tp('jointReport.shot.model', { n }), ...v, field: active ? field : null, caseId: active?.id ?? null });
    uiStore.toast(tp('jointReport.kept', { n }), 'success');
  }

  const watch = () => { void modelStore.model.jointStudies; void modelStore.modelVersion; void resultsStore.results3D; void resultsStore.perCombo3D; };
  const studies = $derived.by(() => { watch(); return jointStudies.list(); });
  const study = $derived(studies.find((s) => s.id === jointStudies.inHand()) ?? null);
  const solved = $derived(!!resultsStore.results3D);
  const selectedNode = $derived(uiStore.selectedNodes.size === 1 ? [...uiStore.selectedNodes][0]! : null);
  const build = $derived.by(() => { watch(); return study ? jointStudies.build(study.id) : null; });
  const input = $derived(build && 'input' in build ? build.input : null);
  const run = $derived(study ? jointStudies.runOf(study.id) : null);
  const running = $derived(run?.status === 'running');
  const fresh = $derived(run && input && run.key === jointFeJson(input) ? run : null);
  const solvedCases = $derived((fresh?.cases ?? []).filter((c): c is FeCaseResult => c !== null));
  const governing = $derived(fresh ? governingCase(fresh.cases) : null);
  const active = $derived(solvedCases.find((c) => c.id === picked) ?? governing);
  const strainLimit = $derived(input?.options?.strainLimit ?? 0.05);
  const view = $derived<JointResultView>({
    field, mesh, strainLimit,
    range: active ? fieldRange(active.analysis, field, strainLimit, fresh?.geometry) : { min: 0, max: 1 },
    deformation: !active || deformation === 'none' ? 0 : deformation === 'true' ? 1 : deformationScale(active.analysis),
  });
  const loads = $derived.by(() => {
    const input = build && 'input' in build ? build.input : null;
    if (!showLoads || !input) return null;
    const id = active?.id ?? forcesCase;
    const c = input.cases.find((x) => x.id === id) ?? input.cases[0];
    if (!c) return null;
    const end = active && input.bearing ? active.analysis.ends.find((e) => e.id === input.bearing) : undefined;
    const axes = end && geometry ? geometry.ends.find((e) => e.member === input.bearing)?.axes : undefined;
    const reaction = end && axes ? { member: input.bearing!, force: [0, 1, 2].map((a) => [0, 1, 2].reduce((t, k) => t + end.reactionForce[k]! * axes[k]![a]!, 0)) as [number, number, number] } : null;
    return { input, forces: new Map(c.forces.map((f) => [f.member, f.forces] as const)), reaction };
  });
  const geometry = $derived(fresh?.geometry && active ? fresh.geometry : build && 'geometry' in build ? build.geometry : null);
  const memberName = (id: number) => study?.members.find((m) => m.id === id)?.name;
  const label = (part: string) => partLabel(part, t, memberName);
  const failure = $derived.by(() => {
    if (build && 'blockedKey' in build && build.blockedKey === 'jointFe.failed') return explainFailure(build.message ?? '', label, tp);
    if (fresh?.status === 'failed') return explainFailure(fresh.message ?? '', label, tp);
    return null;
  });
  const problem = $derived(failure ? null : build && 'blockedKey' in build ? tp(build.blockedKey, { message: build.message ?? '' }) : null);
  const clash = (id: string) => !!failure && failure.parts.some((p) => id === p || id.startsWith(`${p}/`) || id.split(/[>#@]/).includes(p));
  const problemMember = $derived(build && 'blockedKey' in build ? build.member ?? null : null);
  const operationProblem = $derived(build && 'blockedKey' in build && build.operation !== undefined && problem ? { operation: build.operation, message: problem } : null);
  let laidPlates = $state.raw<FePlateInput[]>([]);
  $effect(() => { if (build && 'input' in build) laidPlates = build.input.plates ?? []; });
  const operationPlates = $derived(build && 'input' in build ? build.input.plates ?? [] : laidPlates);
  const loose = $derived(build && 'left' in build ? build.left : []);
  const carriers = $derived(study ? carriersOf(study.members) : []);
  const unjoined = $derived(study ? study.members.filter((m) => !study.connections.some((c) => heldBy(c).includes(m.id)) && !study.connections.some((c) => carrierOf(c) === m.id) && !carriers.includes(m)) : []);
  const caseName = (id: string) => study?.cases.find((c) => c.id === id)?.name || t('jointFe.allLoads');
  const steps = $derived(running && run && input ? input.cases.map((c, i) => {
    const under = run.under[i];
    return run.cases[i] ? { label: caseName(c.id), state: 'done' as const } : under ? { label: caseName(c.id), state: 'now' as const, note: `×${under.multiple.toFixed(2)}` } : { label: caseName(c.id), state: 'next' as const };
  }) : []);

  const update = (patch: Partial<JointStudy>) => { if (study) jointStudies.update(study.id, patch); };
  const stabilityRun = $derived.by(() => { watch(); return study ? jointStudies.stabilityOf(study.id) : null; });
  const stabilityFresh = $derived.by(() => { watch(); return !!study && jointStudies.stabilityCurrent(study.id); });
  const meshRun = $derived.by(() => { watch(); return study ? jointStudies.meshOf(study.id) : null; });
  const meshFresh = $derived.by(() => { watch(); return !!study && jointStudies.meshCurrent(study.id); });
  /** The members whose connection's stiffness can be asked for: those a connection holds, with a section that bends. */
  const stiffnessCandidates = $derived.by(() => {
    if (!study || !build || !('input' in build)) return [];
    const ids = measurable(study, build.input);
    return study.members.filter((m) => ids.includes(m.id));
  });
  function defaultStiffness() {
    const m = stiffnessCandidates[0]!;
    const element = study?.source ? modelStore.elements.get(m.part?.element ?? m.id) : undefined;
    const ni = element ? modelStore.nodes.get(element.nodeI) : undefined, nj = element ? modelStore.nodes.get(element.nodeJ) : undefined;
    const span = ni && nj ? Math.hypot(nj.x - ni.x, nj.y - ni.y, (nj.z ?? 0) - (ni.z ?? 0)) : 6;
    return { member: m.id, axis: 'y' as const, span: Math.round(span * 100) / 100 || 6, braced: false };
  }
  /** The mode of buckling picked, drawn as the joint deflects in it, its largest move a twentieth of the joint, painted from 0 to 1 by the size of its motion. */
  const modeView = $derived.by(() => {
    const run = stabilityRun, pick = mode;
    if (!run?.buckling || !pick || side !== 'stability' || !stabilityFresh) return null;
    const index = run.buckling.cases.findIndex((x) => x.id === pick.caseId);
    const result = index >= 0 ? modeResult(run.buckling, index, pick.mode) : null;
    if (!result) return null;
    const deformation = 0.05 * jointSize(run.buckling.geometry) * 1e3;
    return { result, geometry: run.buckling.geometry, view: { field: 'displacement' as const, mesh, strainLimit, range: fieldRange(result.analysis, 'displacement', strainLimit), deformation } };
  });
  function connection(next: Connection) {
    if (!study) return;
    update({ connections: study.connections.map((c) => (c.id === next.id ? next : c)) });
  }
  function removeConnection(c: Connection) {
    if (!study) return;
    update({ connections: study.connections.filter((x) => x.id !== c.id) });
    focus = null;
  }
  function join(member: number) {
    if (!study) return;
    const settled = settleChords(study.connections, study.members);
    if (settled.some((c) => heldBy(c).includes(member))) { update({ connections: settled }); return; }
    const m = study.members.find((x) => x.id === member);
    const to = carriers.find((c) => c.id !== member) ?? study.members.find((x) => x.id !== member);
    const id = Math.max(0, ...study.connections.map((c) => c.id)) + 1;
    const kind = !to ? 'basePlate' : m?.kind === 'brace' || m?.section?.shape === 'angle' || m?.section?.shape === 'flat' ? 'gusset' : 'endPlate';
    update({ connections: [...study.connections, fitConnection(defaultConnection(kind, id, member, to?.id ?? null), study.members)] });
  }
  let naming = $state<string | null>(null);
  function saveTemplate() {
    if (!study || naming === null) return;
    const saved = jointStudies.saveAsTemplate(study.id, naming);
    naming = null;
    if (saved) uiStore.toast(tp('jointStudy.mine.saved', { name: saved.name }), 'success');
  }
  async function analyze() {
    if (!study) return;
    picked = null;
    mode = null;
    await jointStudies.analyze(study.id);
    if (jointStudies.stabilityOf(study.id)?.status === 'done' && (study.analyses?.buckling || study.analyses?.stiffness)) side = 'stability';
    else if (jointStudies.runOf(study.id)?.status === 'done') side = 'results';
  }
  function started(id: number) {
    jointStudies.pick(id);
    jointView.stopStarting();
    side = 'forces';
    picked = null;
  }
  const memberFocus = (member: number | null) => { focus = member === null ? null : (id) => id === `m${member}` || id.startsWith(`m${member}/`) || id.split(/[>#@]/).some((p) => p.startsWith(`m${member}/`)); };
  const partFocus = (part: string | null) => { focus = part === null ? null : (id) => id === part || id.split(/[>#@]/).includes(part) || part.split(/[>#@]/).includes(id); };
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape' && placing !== null) { placeOn(null); e.stopPropagation(); } }} />
<StudyWorkspace title={t('jointStudy.title')} testid="joint-workspace" {onclose}>
  {#snippet items()}
    {#each studies as s (s.id)}
      {@const b = jointBadge(jointStudies.runOf(s.id))}
      <span class="jw-tab" class:on={study?.id === s.id && !jointView.starting}>
        <button type="button" class="jw-tab-open" role="tab" aria-selected={study?.id === s.id} onclick={() => started(s.id)} data-testid="joint-study">
          <span>{s.name}</span>{#if b.text}<small data-state={b.state}>{b.text}</small>{/if}
        </button>
        <button type="button" class="jw-tab-x" onclick={() => jointStudies.remove(s.id)} aria-label={tp('jointStudy.remove', { name: s.name })} title={tp('jointStudy.remove', { name: s.name })}>×</button>
      </span>
    {/each}
    {#if studies.length}<button type="button" class="jw-add" class:on={jointView.starting} onclick={() => jointView.start()} data-testid="joint-add">+ {t('jointStudy.new')}</button>{/if}
  {/snippet}
  {#snippet tools()}
    {#if study && !jointView.starting}
      <label class="jw-tool">{t('jointFe.quality')}
        <select value={study.quality} onchange={(e) => update({ quality: e.currentTarget.value as JointQuality })} disabled={running} data-testid="joint-fe-quality">
          {#each Object.keys(JOINT_QUALITIES) as q (q)}<option value={q}>{t(`jointFe.quality.${q}`)}</option>{/each}
        </select>
      </label>
      <label class="jw-tool" title={t('jointFe.findLimit.why')}><input type="checkbox" checked={study.findLimit} onchange={(e) => update({ findLimit: e.currentTarget.checked })} disabled={running} data-testid="joint-fe-find-limit" /> {t('jointFe.findLimit')}</label>
      {#if naming === null}
        <button type="button" class="jw-btn" onclick={() => (naming = study.name)} disabled={running} title={t('jointStudy.mine.save.hint')} data-testid="joint-save-template">{t('jointStudy.mine.save')}</button>
      {:else}
        <form class="jw-naming" onsubmit={(e) => { e.preventDefault(); saveTemplate(); }}>
          <input type="text" bind:value={naming} aria-label={t('jointStudy.mine.name')} data-testid="joint-template-name" onkeydown={(e) => { if (e.key === 'Escape') { e.preventDefault(); naming = null; } }} />
          <button type="submit" class="jw-btn jw-go" data-testid="joint-template-confirm">{t('jointStudy.mine.confirm')}</button>
          <button type="button" class="jw-btn" onclick={() => (naming = null)}>{t('jointStudy.mine.cancel')}</button>
        </form>
      {/if}
      <button type="button" class="jw-btn" onclick={() => (reporting = true)} disabled={running} data-testid="joint-report-open">{t('jointReport.open')}</button>
      <button type="button" class="jw-btn" onclick={() => (side = 'design')} disabled={running} title={t('jointDesign.open.hint')} data-testid="joint-sizing-open">{t('jointDesign.open')}</button>
      {#if studies.length > 1}<button type="button" class="jw-btn" onclick={() => (sizingAll = true)} disabled={running} title={t('jointDesign.project.hint')} data-testid="joint-project-sizing-open">{t('jointDesign.project.open')}</button>{/if}
      <button type="button" class="jw-btn jw-go" onclick={analyze} disabled={!input || running} data-testid="joint-fe-run">{running ? t('jointStudy.analyzing') : t(fresh ? 'jointFe.rerun' : 'jointFe.run')}</button>
    {/if}
  {/snippet}

  {#if !study || jointView.starting}
    <JointStart onstarted={started} {solved} {selectedNode} />
  {:else}
    <SplitPane storageKey="joint-editor" size={400} min={300} minOther={420} only={wide ? 'second' : null} label={t('jointStudy.pane.editor')}>
      {#snippet first()}
        <section class="jw-pane" data-testid="joint-editor">
          <div class="jw-scroll">
            <details open>
              <summary>{t('jointStudy.section.connections')} <small>{study.connections.length}</small></summary>
              <p class="jw-dim">{t('jointStudy.connections.hint')}</p>
              <div class="jw-cards">
                {#each study.connections as c (c.id)}
                  <ConnectionCard {study} connection={c} onchange={connection} onremove={() => removeConnection(c)}
                    onfocus={(on) => (focus = on ? connectionParts(c, study.connections.length === 1) : null)}
                    problem={problemMember !== null && heldBy(c).includes(problemMember) ? problem : null} />
                {/each}
              </div>
              {#if unjoined.length}
                <div class="jw-unjoined" data-testid="joint-unjoined">
                  {#each unjoined as m (m.id)}
                    <button type="button" class="jw-join" onclick={() => join(m.id)} data-testid="joint-join" data-member={m.id}>+ {tp('jointStudy.connection.add', { name: m.name })}</button>
                  {/each}
                </div>
              {/if}
              {#if carriers.length}<p class="jw-dim">{tp('jointStudy.carriers', { names: carriers.map((m) => study.members.find((x) => x.id === m.id)?.name ?? `#${m.id}`).join(', ') })}</p>{/if}
              {#if loose.length}<p class="jw-warn" data-testid="joint-loose">{tp('jointStudy.leftOut', { names: loose.map((id) => study.members.find((m) => m.id === id)?.name ?? `#${id}`).join(', ') })}</p>{/if}
            </details>
            <details open={!!study.operations?.length}>
              <summary>{t('jointStudy.section.operations')} <small>{study.operations?.length ?? 0}</small></summary>
              <OperationsEditor {study} plates={operationPlates} problem={operationProblem} {placing} anchored={!!anchor} onplace={placeOn} onchange={(operations) => update({ operations })} onfocus={(parts) => (focus = parts)} />
            </details>
            <details open>
              <summary>{t('jointStudy.section.members')} <small>{study.members.length}</small></summary>
              <MembersEditor {study} onchange={update} onfocus={memberFocus} />
            </details>
            <details>
              <summary>{t('jointStudy.section.steel')}</summary>
              <div class="jw-row">
                <NumberField label={t('jointStudy.steel.plateFy')} unit="MPa" value={study.plate.fy} onchange={(v) => v && update({ plate: { ...study.plate, fy: v } })} testid="joint-plate-fy" />
                <NumberField label={t('jointStudy.steel.plateFu')} unit="MPa" value={study.plate.fu} onchange={(v) => v && update({ plate: { ...study.plate, fu: v } })} testid="joint-plate-fu" />
                <NumberField label={t('jointStudy.steel.weldFexx')} unit="MPa" value={study.weldFexx} onchange={(v) => v && update({ weldFexx: v })} testid="joint-weld-fexx" />
              </div>
              <label class="jw-check" title={t('jointStudy.steel.directional.hint')}><input type="checkbox" checked={!!study.directionalWelds} onchange={(e) => update({ directionalWelds: e.currentTarget.checked })} data-testid="joint-weld-directional" /> {t('jointStudy.steel.directional')}</label>
              <div class="jw-row">
                <label class="jw-tool" title={t('jointStudy.steel.weldStress.hint')}>{t('jointStudy.steel.weldStress')}
                  <select value={study.weldStress ?? 'segment'} onchange={(e) => update({ weldStress: e.currentTarget.value === 'peak' ? 'peak' : undefined })} data-testid="joint-weld-stress">
                    <option value="segment">{t('jointStudy.steel.weldStress.segment')}</option>
                    <option value="peak">{t('jointStudy.steel.weldStress.peak')}</option>
                  </select>
                </label>
                <label class="jw-tool" title={t('jointStudy.steel.friction.hint')}>{t('jointStudy.steel.friction')}
                  <select value={String(study.friction ?? 0)} onchange={(e) => { const mu = Number(e.currentTarget.value); update({ friction: mu > 0 ? mu : undefined }); }} data-testid="joint-friction">
                    <option value="0">{t('jointStudy.steel.friction.none')}</option>
                    <option value="0.3">{t('jointStudy.steel.friction.a')}</option>
                    <option value="0.5">{t('jointStudy.steel.friction.b')}</option>
                  </select>
                </label>
              </div>
              <div class="jw-row">
                <NumberField label={t('jointStudy.steel.strainLength')} unit="mm" value={study.strainLength ?? null} auto={0} placeholder={t('jointStudy.steel.strainLength.auto')} title={t('jointStudy.steel.strainLength.hint')} onchange={(v) => update({ strainLength: v !== null && v > 0 ? v : undefined })} testid="joint-strain-length" />
              </div>
            </details>
            <details data-testid="joint-analyses">
              <summary>{t('jointStudy.section.analyses')}</summary>
              <p class="jw-dim">{t('jointStudy.analyses.hint')}</p>
              <label class="jw-check" title={t('jointStudy.analyses.geometric.hint')}><input type="checkbox" checked={!!study.analyses?.geometric} onchange={(e) => update({ analyses: { ...study.analyses, geometric: e.currentTarget.checked, imperfection: e.currentTarget.checked ? study.analyses?.imperfection ?? { mode: 0, amplitude: null, reversed: false } : study.analyses?.imperfection ?? null } })} data-testid="joint-analysis-geometric" /> {t('jointStudy.analyses.geometric')}</label>
              {#if study.analyses?.geometric}
                <div class="jw-sub">
                  <label class="jw-check" title={t('jointStudy.analyses.corotational.hint')}><input type="checkbox" checked={!!study.analyses.corotational} onchange={(e) => update({ analyses: { ...study.analyses, corotational: e.currentTarget.checked || undefined } })} data-testid="joint-analysis-corotational" /> {t('jointStudy.analyses.corotational')}</label>
                  <label class="jw-check" title={t('jointStudy.analyses.imperfection.hint')}><input type="checkbox" checked={!!study.analyses.imperfection} onchange={(e) => update({ analyses: { ...study.analyses, imperfection: e.currentTarget.checked ? { mode: 0, amplitude: null, reversed: false } : null } })} data-testid="joint-analysis-imperfection" /> {t('jointStudy.analyses.imperfection')}</label>
                  {#if study.analyses.imperfection}
                    {@const im = study.analyses.imperfection}
                    <div class="jw-row">
                      <label class="jw-tool">{t('jointStudy.imperfection.mode')}
                        <select value={im.mode} onchange={(e) => update({ analyses: { ...study.analyses, imperfection: { ...im, mode: Number(e.currentTarget.value) } } })} data-testid="joint-imperfection-mode">
                          {#each [0, 1, 2, 3, 4, 5] as k (k)}<option value={k}>{k + 1}</option>{/each}
                        </select>
                      </label>
                      <NumberField label={t('jointStudy.imperfection.amplitude')} unit="mm" value={im.amplitude} auto={active?.analysis.imperfection ? Math.round(1e5 * active.analysis.imperfection.amplitude) / 100 : 0} title={t('jointStudy.imperfection.amplitude.hint')} onchange={(v) => update({ analyses: { ...study.analyses, imperfection: { ...im, amplitude: v !== null && v > 0 ? v : null } } })} testid="joint-imperfection-amplitude" />
                    </div>
                    <label class="jw-check"><input type="checkbox" checked={im.reversed} onchange={(e) => update({ analyses: { ...study.analyses, imperfection: { ...im, reversed: e.currentTarget.checked } } })} data-testid="joint-imperfection-reversed" /> {t('jointStudy.imperfection.reversed')}</label>
                    <p class="jw-dim">{t('jointStudy.imperfection.hint')}</p>
                  {/if}
                </div>
              {/if}
              <label class="jw-check" title={t('jointStudy.analyses.buckling.hint')}><input type="checkbox" checked={!!study.analyses?.buckling} onchange={(e) => update({ analyses: { ...study.analyses, buckling: e.currentTarget.checked } })} data-testid="joint-analysis-buckling" /> {t('jointStudy.analyses.buckling')}</label>
              <label class="jw-check"><input type="checkbox" checked={!!study.analyses?.stiffness} onchange={(e) => update({ analyses: { ...study.analyses, stiffness: e.currentTarget.checked ? defaultStiffness() : null } })} data-testid="joint-analysis-stiffness" disabled={!stiffnessCandidates.length} /> {t('jointStudy.analyses.stiffness')}</label>
              {#if !stiffnessCandidates.length}<p class="jw-dim" data-testid="joint-stiffness-none">{t('jointStudy.stiffness.none')}</p>{/if}
              {#if study.analyses?.stiffness}
                {@const st = study.analyses.stiffness}
                <div class="jw-row">
                  <label class="jw-tool">{t('jointStudy.stiffness.member')}
                    <select value={st.member} onchange={(e) => update({ analyses: { ...study.analyses, stiffness: { ...st, member: Number(e.currentTarget.value) } } })} data-testid="joint-stiffness-member">
                      {#each stiffnessCandidates as m (m.id)}<option value={m.id}>{m.name}</option>{/each}
                    </select>
                  </label>
                  <label class="jw-tool">{t('jointStudy.stiffness.axis')}
                    <select value={st.axis} onchange={(e) => update({ analyses: { ...study.analyses, stiffness: { ...st, axis: e.currentTarget.value as 'y' | 'z' } } })} data-testid="joint-stiffness-axis">
                      <option value="y">My</option><option value="z">Mz</option>
                    </select>
                  </label>
                  <NumberField label={t('jointStudy.stiffness.span')} unit="m" value={st.span} onchange={(v) => v && v > 0 && update({ analyses: { ...study.analyses, stiffness: { ...st, span: v } } })} testid="joint-stiffness-span" />
                </div>
                <label class="jw-check"><input type="checkbox" checked={st.braced} onchange={(e) => update({ analyses: { ...study.analyses, stiffness: { ...st, braced: e.currentTarget.checked } } })} data-testid="joint-stiffness-braced" /> {t('jointStudy.stiffness.braced')}</label>
              {/if}
            </details>
          </div>
        </section>
      {/snippet}
      {#snippet second()}
        <SplitPane storageKey="joint-side" sized="second" size={420} min={320} minOther={360} only={wide ? 'first' : null} label={t('jointStudy.pane.side')}>
          {#snippet first()}
            <section class="jw-pane jw-view">
              <div class="jw-bar">
                {#if active}
                  <label>{t('jointFe.combination')}
                    <select value={active.id} onchange={(e) => (picked = e.currentTarget.value)} data-testid="joint-fe-case">
                      {#each solvedCases as c (c.id)}<option value={c.id}>{caseName(c.id)} · {c.analysis.loadFactor >= 1 - 1e-9 ? `η ${c.utilization.toFixed(2)}` : `${Math.round(100 * c.analysis.loadFactor)} %`}</option>{/each}
                    </select>
                  </label>
                  <label>{t('jointFe.field')}
                    <select bind:value={field} data-testid="joint-fe-field">
                      {#each fieldsOf(active?.analysis) as f (f)}<option value={f}>{t(`jointFe.field.${f}`)}</option>{/each}
                    </select>
                  </label>
                  <label>{t('jointFe.deformation')}
                    <select bind:value={deformation} data-testid="joint-fe-deformation">
                      <option value="none">×0</option>
                      <option value="true">×1</option>
                      <option value="auto">×{deformationScale(active.analysis)}</option>
                    </select>
                  </label>
                  <label class="jw-check"><input type="checkbox" bind:checked={mesh} data-testid="joint-fe-mesh" /> {t('jointFe.mesh')}</label>
                {:else if geometry}
                  <span class="jw-dim" data-testid="joint-parts">{tp('jointStudy.parts', { plates: geometry.plates.filter((p) => p.part === p.id).length, bolts: geometry.bolts.length, welds: geometry.welds.length })}</span>
                {/if}
                {#if geometry}<label class="jw-check"><input type="checkbox" bind:checked={showLoads} data-testid="joint-fe-loads" /> {t('jointFe.loads')}</label>{/if}
                <button type="button" class="jw-btn jw-wide" onclick={() => (wide = !wide)} aria-pressed={wide} title={t(wide ? 'feStudy.restore' : 'feStudy.maximize')} data-testid="joint-maximize">{wide ? '⤡' : '⤢'} <span>{t(wide ? 'feStudy.restore' : 'feStudy.maximize')}</span></button>
              </div>
              {#if problem}<p class="jw-bad" data-testid="joint-fe-blocked">{problem}</p>{/if}
              {#if run && !fresh && run.status !== 'running'}<p class="jw-dim" data-testid="joint-fe-stale">{t('jointFe.stale')}</p>{/if}
              {#if failure}<p class="jw-bad" data-testid="joint-fe-failed">{failure.text}</p>{/if}
              {#if run?.status === 'stopped' && fresh}<p class="jw-dim">{t('jointStudy.stopped')}</p>{/if}
              <div class="jw-canvas">
                {#if geometry}
                  <JointFeViewer height="100%" geometry={modeView?.geometry ?? geometry} result={placing !== null ? null : modeView?.result ?? active} picking={placing !== null} onpick={placeAt} marker={anchor?.point ?? null} view={modeView?.view ?? view} loads={modeView ? null : loads} onkeep={keep} focus={focus ?? (failure?.parts.length ? clash : null)} legendTitle={modeView ? t('jointStudy.buckling.shape') : t(`jointFe.field.${field}`)} legendUnit={modeView ? '' : JOINT_FE_UNITS[field]} fitLabel={t('jointFe.fit')} ariaLabel={t('jointFe.view')} />
                {/if}
                {#if running && run}
                  <div class="jw-over">
                    <StudyProgress title={t('jointFe.progress.title')} share={jointRunShare(run)} since={run.startedAt} {steps} onstop={() => jointStudies.stop(study.id)} />
                  </div>
                {/if}
              </div>
            </section>
          {/snippet}
          {#snippet second()}
            <section class="jw-pane">
              <div class="jw-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={side === 'forces'} class:on={side === 'forces'} onclick={() => (side = 'forces')} data-testid="joint-tab-forces">{t('jointStudy.tab.forces')}</button>
                <button type="button" role="tab" aria-selected={side === 'results'} class:on={side === 'results'} onclick={() => (side = 'results')} disabled={!active} data-testid="joint-tab-results">{t('jointStudy.tab.results')}</button>
                <button type="button" role="tab" aria-selected={side === 'design'} class:on={side === 'design'} onclick={() => (side = 'design')} data-testid="joint-tab-design">{t('jointDesign.tab')}</button>
                {#if stabilityRun}<button type="button" role="tab" aria-selected={side === 'stability'} class:on={side === 'stability'} onclick={() => (side = 'stability')} data-testid="joint-tab-stability">{t('jointStudy.tab.stability')}</button>{/if}
              </div>
              <div class="jw-scroll">
                {#if side === 'design'}
                  <JointSizing {study} run={sizingRun} prefs={jointSizing.preferences()} onprefs={(p) => jointSizing.setPreferences(p)} onsize={size} onstop={() => jointSizing.stop(study.id)}
                    onapply={() => { side = 'results'; void jointSizing.apply(study.id); }} ondiscard={() => jointSizing.discard(study.id)} {label} {memberName} />
                {:else if side === 'stability' && stabilityRun}
                  <JointStability run={stabilityRun} stale={!stabilityFresh} {caseName} picked={mode} onpick={(p) => (mode = p)} applicable={!!study.source} onapply={() => { const done = jointStudies.applyStiffness(study.id); if (done === 'applied') uiStore.toast(t('jointStudy.stiffness.applied'), 'success'); else if (done === 'notAligned') uiStore.toast(t('jointStudy.stiffness.notAligned'), 'error'); }} />
                {:else if side === 'results' && active}
                  <JointEvidence result={active} tolerance={build && 'input' in build ? build.input.options?.control?.tolerance ?? 1e-4 : 1e-4} geometric={!!study.analyses?.geometric} mesh={meshRun} fresh={meshFresh} whole={isWhole(study, loose)} onverify={() => jointStudies.verifyMesh(study.id, active.id)} />
                  <JointResults result={active} seconds={fresh?.seconds ?? 0} onpart={partFocus} name={memberName} />
                {:else}
                  <ForcesEditor {study} bearing={build && 'input' in build && build.input.bearing ? Number(build.input.bearing.slice(1)) : null} onpick={(id) => (forcesCase = id)} onchange={(cases) => update({ cases })} {...(study.source ? { onrefresh: () => jointStudies.refresh(study.id) } : {})} />
                {/if}
              </div>
            </section>
          {/snippet}
        </SplitPane>
      {/snippet}
    </SplitPane>
  {/if}
</StudyWorkspace>
{#if reporting && study}<JointReportDialog current={study.id} onclose={() => (reporting = false)} />{/if}
{#if sizingAll}<JointProjectSizing onclose={() => (sizingAll = false)} />{/if}

<style>
  .jw-tab { flex: none; display: inline-flex; align-items: stretch; border: 1px solid var(--st-hair); border-radius: 4px; background: var(--st-surface-2); overflow: hidden; }
  .jw-tab.on { border-color: var(--st-accent); background: var(--st-surface-3); }
  .jw-tab-open { display: inline-flex; align-items: baseline; gap: 6px; font: inherit; font-size: 0.76rem; padding: 3px 4px 3px 10px; border: 0; background: none; color: var(--st-text-2); cursor: pointer; white-space: nowrap; }
  .jw-tab.on .jw-tab-open { color: var(--st-text); font-weight: 600; }
  .jw-tab-open small { font-family: var(--st-mono); font-weight: 400; font-variant-numeric: tabular-nums; color: var(--st-text-3); }
  .jw-tab-open small[data-state='ok'] { color: var(--st-ok); }
  .jw-tab-open small[data-state='bad'] { color: var(--st-danger); }
  .jw-tab-x { border: 0; background: none; color: var(--st-text-3); cursor: pointer; padding: 0 7px; font-size: 0.9rem; }
  .jw-tab-x:hover { color: var(--st-danger); }
  .jw-add, .jw-btn { flex: none; font: inherit; font-size: 0.74rem; padding: 3px 10px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: var(--st-surface-2); color: var(--st-text); cursor: pointer; white-space: nowrap; }
  .jw-add.on { border-color: var(--st-accent); }
  .jw-go { background: var(--st-accent, var(--st-surface-3)); color: var(--st-on-accent, var(--st-text)); border-color: var(--st-accent); font-weight: 600; padding: 4px 14px; }
  .jw-btn:disabled { opacity: 0.55; cursor: default; }
  .jw-tool { display: inline-flex; align-items: center; gap: 4px; color: var(--st-text-2); font-size: 0.74rem; white-space: nowrap; }
  .jw-pane { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  .jw-scroll { flex: 1; min-height: 0; overflow: auto; padding: 8px 12px 16px; display: flex; flex-direction: column; gap: 10px; }
  details { border-bottom: 1px solid var(--st-hair); padding-bottom: 10px; }
  summary { cursor: pointer; font-size: 0.72rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: var(--st-text-2); padding: 4px 0 8px; }
  summary small { font-weight: 400; color: var(--st-text-3); margin-left: 4px; }
  .jw-cards { display: flex; flex-direction: column; gap: 8px; }
  .jw-unjoined { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .jw-join { font: inherit; font-size: 0.74rem; padding: 4px 10px; border: 1px dashed var(--st-hair-strong); border-radius: 4px; background: none; color: var(--st-text); cursor: pointer; }
  .jw-join:hover { border-color: var(--st-accent); }
  .jw-row { display: flex; flex-wrap: wrap; gap: 6px 12px; }
  .jw-dim { margin: 4px 0; color: var(--st-text-3); font-size: 0.7rem; line-height: 1.45; }
  .jw-naming { display: inline-flex; gap: 4px; align-items: center; }
  .jw-naming input { font: inherit; font-size: 0.74rem; padding: 2px 6px; border: 1px solid var(--st-hair-strong); border-radius: 4px; width: 12rem; background: var(--st-surface); color: var(--st-text); }
  .jw-sub { margin-left: 18px; padding-left: 8px; border-left: 1px solid var(--st-hair); }
  .jw-warn { margin: 4px 0; color: var(--st-warn); font-size: 0.72rem; }
  .jw-bad { margin: 0; color: var(--st-red-text); font-size: 0.74rem; }
  .jw-view { padding: 8px 10px; gap: 6px; }
  .jw-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; }
  .jw-bar label { display: flex; align-items: center; gap: 4px; color: var(--st-text-2); font-size: 0.74rem; }
  .jw-check { display: flex; align-items: center; gap: 4px; }
  .jw-wide { margin-left: auto; }
  .jw-canvas { flex: 1; min-height: 14rem; position: relative; display: flex; }
  .jw-canvas > :global(.jfv) { flex: 1; }
  .jw-over { position: absolute; inset: 0; display: grid; place-items: center; background: color-mix(in srgb, var(--st-surface) 55%, transparent); z-index: 20; }
  .jw-tabs { display: flex; gap: 4px; padding: 8px 12px 0; }
  .jw-tabs button { flex: 1; font: inherit; font-size: 0.74rem; padding: 4px 8px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: var(--st-surface-2); color: var(--st-text-2); cursor: pointer; }
  .jw-tabs button.on { border-color: var(--st-accent); color: var(--st-text); font-weight: 600; }
  .jw-tabs button:disabled { opacity: 0.5; cursor: default; }
  select { font: inherit; font-size: 0.74rem; padding: 2px 4px; border: 1px solid var(--st-hair-strong); border-radius: 3px; background: var(--st-surface); color: var(--st-text); }
  button:focus-visible, select:focus-visible, input:focus-visible, summary:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
  @media (max-width: 760px) { .jw-wide span { display: none; } }
</style>
