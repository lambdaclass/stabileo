<script lang="ts">
  import { holdPrerender } from '../../../../lib/prerender-hold';
  import { tBatch } from '../../batch-i18n';
  import { Background } from '../kit/background.svelte';
  import { STEEL, loadSections, shortName, type CodeId, type Section } from '../kit/catalog';
  import { editorLink, profileOf, steelOf } from '../kit/editor.svelte';
  import { engineState } from '../kit/engine.svelte';
  import { tk, tb } from '../kit/i18n';
  import { readerCode } from '../kit/reader';
  import Studio from '../kit/Studio.svelte';
  import { fixed, force, mass, metres, millimetres, moment, percent, quantity } from '../kit/units';
  import { UrlState } from '../kit/url-state.svelte';
  import BeamControls from './BeamControls.svelte';
  import BeamStage from './BeamStage.svelte';
  import BeamVerdict, { type Better } from './BeamVerdict.svelte';
  import { pickSection } from './pick';
  import { solveBeam } from './solve';
  import { SCHEMA, defaultState, settle, type BeamState } from './state';
  import { sweep, type Goal, type Sweep } from './sweep';

  let { id }: { id: string } = $props();
  const moving = $derived(id === 'three-support-beam');
  const url = new UrlState<BeamState>(SCHEMA, defaultState((() => id === 'three-support-beam')(), readerCode()), { settle, always: ['code'] });
  const s = $derived(url.now);
  let goal = $state<Goal>('moment');
  let wanted = $state(1);
  const focus = $derived(Math.min(wanted, s.supports.length - 1));

  let shelf = $state.raw<{ code: CodeId; sections: Section[] } | null>(null);
  $effect(() => {
    const { code } = s;
    if (shelf?.code === code) return;
    let live = true;
    void holdPrerender(loadSections(code, 'beam').then(all => { if (live) shelf = { code, sections: [...all].sort((a, b) => a.mass - b.mass) }; }));
    return () => { live = false; };
  });
  const sections = $derived(shelf?.code === s.code ? shelf.sections : null);
  const by = $derived(sections?.[0] ?? null);
  const rough = $derived(engineState.solver && by ? solveBeam(engineState.solver, s, by) : null);
  const section = $derived.by(() => {
    if (!rough || !by || !sections) return null;
    return s.section ? sections.find(c => c.name === s.section) ?? pickSection(s, rough, by, sections) : pickSection(s, rough, by, sections);
  });
  const shown = $derived(section ?? sections?.at(-1) ?? null);
  const r = $derived(rough && shown ? (shown === by ? rough : solveBeam(engineState.solver!, s, shown)) : null);

  const finder = new Background<{ key: string; sweep: Sweep | null }>();
  const task = $derived(JSON.stringify([s.length, s.supports.map((x, i) => (i === focus ? null : x)), s.left, s.right, s.dead, s.live, s.on, s.points, s.code, goal, focus]));
  $effect(() => {
    const engine = engineState.solver, ref = by, key = task;
    if (!engine || !ref) return;
    const now = s, which = focus, what = goal;
    finder.run(key, function* () { return { key, sweep: yield* sweep(engine, now, ref, which, what) }; });
  });
  $effect(() => () => finder.cancel());
  const current = $derived(finder.value?.key === task);
  const curve = $derived(finder.value && (current || finder.value.sweep?.goal === goal) ? finder.value.sweep : null);
  const found = $derived(current ? curve : null);
  const scale = $derived(goal === 'deflection' && by && shown ? by.i / shown.i : 1);
  const value = $derived(r ? Math.abs(goal === 'moment' ? r.peak.v : r.sag.v) : 0);
  const better = $derived.by((): Better | null => {
    const engine = engineState.solver;
    if (!found || !engine || !by || !sections) return null;
    const there = { ...s, supports: s.supports.map((x, i) => (i === found.support ? found.best.x : x)) };
    return { x: found.best.x, v: found.best.v * scale, section: pickSection(there, solveBeam(engine, there, by), by, sections) };
  });
  let last: number | null = null;
  const score = $derived.by(() => { if (better && value > 0) last = Math.min(100, Math.round(100 * better.v / value)); return finder.value?.sweep === null && current ? null : last; });

  const link = $derived.by(() => {
    if (!r || !shown) return null;
    const steel = STEEL[s.code].beam;
    return editorLink(r.model, tBatch(`tools.${id}`), { sections: new Map([[1, profileOf(shown)]]), materials: new Map([[1, steelOf(steel, shown)]]) });
  });
  const set = (patch: Partial<BeamState>) => url.set(patch);
  const rest = () => url.commit();
  function take() { if (found) { url.commit(); set({ supports: s.supports.map((x, i) => (i === found.support ? found.best.x : x)) }); url.commit(); } }
  const lifted = $derived(r ? r.reactions.findIndex(p => p.r < -1e-6 * r.total) : -1);
  const overSupport = $derived(r ? s.supports.some(x => Math.abs(x - r.peak.x) < 1e-6 * s.length) : false);
</script>

<Studio {id} state={url} pending={!r || !current} editor={link}>
  {#snippet verdict()}<BeamVerdict {s} {r} {section} {focus} {better} {value} {goal} stale={!current} {score} ontake={take} />{/snippet}
  {#snippet stage()}
    <BeamStage {s} {r} sweep={curve} {scale} bind:focus={() => focus, v => (wanted = v)} {badge} onset={set} onhold={() => url.hold()} onrest={rest} />
    <p class="hint" class:warn={lifted >= 0}>{lifted >= 0 ? tb('uplift', { n: lifted + 1 }) : tb('hint')}</p>
    <dl class="readouts">
      <div><dt>{tb('peak')}</dt><dd data-testid="beam-moment">{r ? moment(Math.abs(r.peak.v)) : '–'}</dd><small>{r ? tb(overSupport ? 'peak.support' : 'peak.span', { x: metres(r.peak.x) }) : ' '}</small></div>
      <div><dt>{tb('shearPeak')}</dt><dd data-testid="beam-shear">{r ? force(Math.abs(r.shearPeak.v)) : '–'}</dd><small>{r ? tb('at', { x: metres(r.shearPeak.x) }) : ' '}</small></div>
      <div><dt>{tb('goal.deflection')}</dt><dd class:bad={r && r.sagUse > 1} data-testid="beam-sag">{r ? millimetres(Math.abs(r.sagWorst.v)) : '–'}</dd><small>{r ? tk('studio.max', { v: millimetres(r.sagLimit) }) : ' '}</small></div>
      <div><dt>{tb('profile')}</dt><dd data-testid="beam-profile">{shown ? shortName(shown) : '–'}</dd><small>{r && shown ? `${quantity(r.stress)} MPa · ${mass(shown.mass * s.length)}` : ' '}</small></div>
    </dl>
  {/snippet}
  {#snippet controls()}<BeamControls {s} sections={sections ?? []} {section} {goal} {moving} onset={set} onrest={rest} ongoal={v => (goal = v)} />{/snippet}
  {#snippet below()}
    <details><summary>{tb('method')}</summary><div><p>{tb('method.text')}</p>{#if r}<p>{tb('reactions')}: {r.reactions.map(p => force(p.r)).join(' · ')} · M(x) {percent(r.use)} fy · E = {fixed(STEEL[s.code].beam.e / 1000, 0)} GPa</p>{/if}</div></details>
  {/snippet}
</Studio>
{#snippet badge()}{#if r}<span class="pulse tone-{score === null || score >= 98 ? 'good' : 'fair'}" aria-hidden="true">{moment(Math.abs(r.peak.v))}{shown ? ` · ${shortName(shown)}` : ''}</span>{/if}{/snippet}

<style>
  .warn { color: var(--st-warn); }
</style>
