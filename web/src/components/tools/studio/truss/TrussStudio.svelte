<script lang="ts">
  import { Background } from '../kit/background.svelte';
  import Choice from '../kit/Choice.svelte';
  import Info from '../kit/Info.svelte';
  import Studio from '../kit/Studio.svelte';
  import { STEEL, loadSections, type Section } from '../kit/catalog';
  import { editorLink } from '../kit/editor.svelte';
  import { engineState } from '../kit/engine.svelte';
  import { tk, ts } from '../kit/i18n';
  import { readerCode } from '../kit/reader';
  import { fixed, mass, millimetres, percent, quantity } from '../kit/units';
  import { UrlState } from '../kit/url-state.svelte';
  import { holdPrerender } from '../../../../lib/prerender-hold';
  import { tBatch } from '../../batch-i18n';
  import { GRAVITY, assess, loadingOn, refuse, size, stock, type Loads, type Sizes } from './assess';
  import { trussForEditor } from './editor';
  import { search, rivals, type Found } from './search';
  import type { Geometry } from './shapes';
  import { SCHEMA, defaultState, drawnFrom, geometryOf, type TrussState } from './state';
  import TrussControls from './TrussControls.svelte';
  import TrussDetail from './TrussDetail.svelte';
  import TrussStage, { type Mode, type View } from './TrussStage.svelte';
  import TrussVerdict from './TrussVerdict.svelte';
  import { levelOf, scoreOf } from './verdict';

  const FORCE_LEGEND = [['tension', 'var(--st-tension)'], ['compression', 'var(--dev)'], ['idle', 'var(--fg-2)']];
  const USE_LEGEND = [['use.over', 'var(--st-danger)'], ['use.full', 'var(--st-ok)'], ['use.half', 'var(--st-warn)'], ['use.spare', 'var(--fg-2)']];
  let { id }: { id: string } = $props();
  const url = new UrlState<TrussState>(SCHEMA, defaultState(readerCode()), { always: ['code'] });
  const s = $derived(url.now);
  let view = $state<View>('forces');
  let mode = $state<Mode>('move');
  let symmetric = $state(true);
  let values = $state(false);
  let picked = $state<number | null>(null);

  let shelf = $state.raw<{ key: string; sections: Section[] } | null>(null);
  $effect(() => {
    const { code, form } = s, key = `${code}${form}`;
    if (shelf?.key === key) return;
    let live = true;
    void holdPrerender(loadSections(code, form).then(all => { if (live) shelf = { key, sections: stock(code, all) }; }));
    return () => { live = false; };
  });
  const sections = $derived(shelf?.key === `${s.code}${s.form}` ? shelf.sections : null);
  const g = $derived(geometryOf(s));
  const loads = $derived<Loads>({ deck: s.deck, dead: s.dead, live: s.live, hang: s.hang, hangAt: s.hangAt });

  const chosen = $derived.by((): Sizes | null => {
    if (!sections || s.auto) return null;
    const middle = sections[Math.floor(sections.length / 3)], named = (name: string) => sections.find(section => section.name === name) ?? middle;
    return { top: named(s.top), bottom: named(s.bottom), web: named(s.web) };
  });
  const answer = $derived.by(() => {
    const engine = engineState.solver;
    if (!engine || !sections) return null;
    const any = { top: sections[0], bottom: sections[0], web: sections[0] };
    const refusal = refuse(engine, g, chosen ?? any, STEEL[s.code][s.form]);
    if (refusal) return { refusal, a: null };
    const loading = loadingOn(g, loads);
    return { refusal: null, a: chosen ? assess(engine, g, s.code, chosen, loading) : size(engine, g, s.code, sections, loading) };
  });
  const a = $derived(answer?.a ?? null);
  const refusal = $derived(answer?.refusal ?? null);

  const finder = new Background<{ key: string; found: Found }>();
  const task = $derived(`${s.code}|${s.form}|${s.span}|${JSON.stringify(loads)}|${s.shape === 'cantilever'}`);
  $effect(() => {
    const engine = engineState.solver, stockNow = sections, key = task;
    if (!engine || !stockNow) return;
    const { span, code, shape } = s, now = loads;
    finder.run(key, function* () { return { key, found: yield* search(engine, stockNow, { span, code, loads: now, shapes: rivals(shape) }) }; });
  });
  $effect(() => () => finder.cancel());

  const found = $derived(finder.value?.found ?? null);
  const current = $derived(finder.value?.key === task);
  const best = $derived(current ? found?.best ?? null : null);
  let last: number | null = null;
  const score = $derived.by(() => { if (a && best) last = scoreOf(a, best.mass); return last; });
  const level = $derived(a ? levelOf(a, score) : null);
  const own = $derived(!!a && !!best && a.mass <= best.mass * 1.005);
  const link = $derived.by(() => { if (!a) return null; const { model, options } = trussForEditor(a, loads); return editorLink(model, tBatch(`tools.${id}`), options); });

  const set = (patch: Partial<TrussState>) => url.set(patch);
  const rest = () => url.commit();
  function redraw(next: Geometry) { if (next !== g) { set({ drawn: drawnFrom(next, s.span, s.height) }); picked = null; } }
  function take() { if (best) { url.commit(); set({ shape: best.shape, height: best.height, panels: best.panels, drawn: null, auto: true, top: '', bottom: '', web: '' }); url.commit(); } }
</script>

<Studio {id} state={url} pending={!answer || (!!a && !current)} editor={link}>
  {#snippet verdict()}<TrussVerdict {a} {refusal} {level} {score} {best} {own} stale={!current} ontry={take} />{/snippet}
  {#snippet stage()}
    <div class="toolbar">
      <Choice label={ts('mode')} hideLabel value={mode} options={(['move', 'add', 'erase'] as const).map(id => ({ id, label: ts(`mode.${id}`) }))} onchange={v => (mode = v)} testid="truss-mode" />
      <Choice label={ts('view')} hideLabel value={view} options={(['forces', 'use', 'moved'] as const).map(id => ({ id, label: ts(`show.${id}`) }))} onchange={v => (view = v)} testid="truss-view" />
      <label class="tick"><input type="checkbox" bind:checked={symmetric} />{ts('symmetric')}</label>
      <label class="tick"><input type="checkbox" bind:checked={values} />{ts('values')}</label>
    </div>
    <TrussStage {s} {g} {a} {refusal} {view} {mode} {symmetric} {values} bind:picked {badge} onset={set} ondraw={redraw} onhold={() => url.hold()} onrest={rest} />
    <dl class="readouts" class:faded={!a}>
      <div><dt>{tk('studio.weight')}</dt><dd data-testid="truss-mass">{a ? mass(a.mass) : '–'}</dd><small>{a ? ts('weightTimes', { times: fixed(a.load / (a.mass * GRAVITY / 1000), 0) }) : ' '}</small></div>
      <div><dt>{ts('utilisation')} <Info label={ts('utilisation')}>{ts('about.utilisation')}</Info></dt><dd class:bad={a && a.utilisation > 1} data-testid="truss-utilisation">{a ? percent(a.utilisation) : '–'}</dd><small>{a ? ts(`group.${g.bars[a.governing].group}`) : ' '}</small></div>
      <div><dt>{ts('sag')} <Info label={ts('sag')}>{ts('about.sag')}</Info></dt><dd class:bad={a && a.sag > a.sagLimit} data-testid="truss-sag">{a ? millimetres(a.sag) : '–'}</dd><small>{a ? tk('studio.max', { v: millimetres(a.sagLimit) }) : ' '}</small></div>
      <div><dt>{ts('steelUse')} <Info label={ts('steelUse')}>{ts('about.steelUse')}</Info></dt><dd data-testid="truss-steel-use">{a ? percent(a.steelUse) : '–'}</dd><small>{a ? ts('perKilo', { v: quantity(a.forceSum / a.mass) }) : ' '}</small></div>
    </dl>
    <p class="legend foot">
      {#each view === 'use' ? USE_LEGEND : FORCE_LEGEND as [key, colour] (key)}<span><i style:--c={colour}></i>{ts(key)}</span>{/each}
    </p>
  {/snippet}
  {#snippet controls()}<TrussControls {s} {found} sections={sections ?? []} sizes={a?.sizes ?? chosen} onset={set} onrest={rest} />{/snippet}
  {#snippet below()}{#if a}<TrussDetail {a} />{/if}{/snippet}
</Studio>
{#snippet badge()}{#if a}<span class="pulse tone-{level === 'good' ? 'good' : level === 'fails' || level === 'sags' ? 'bad' : 'fair'}" aria-hidden="true">{percent(a.utilisation)} · {mass(a.mass)}</span>{/if}{/snippet}

<style>
  .foot { margin: 0; padding: .4rem .8rem .55rem; border-top: 1px solid var(--hair); }
  .faded { opacity: .6; }
</style>
