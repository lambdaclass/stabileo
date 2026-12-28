<script lang="ts">
  import { tBatch } from '../../batch-i18n';
  import { WORKING } from '../beam/pick';
  import { Background } from '../kit/background.svelte';
  import { STEEL, shortName, type Section } from '../kit/catalog';
  import Choice from '../kit/Choice.svelte';
  import { editorLink } from '../kit/editor.svelte';
  import { engineState } from '../kit/engine.svelte';
  import Field from '../kit/Field.svelte';
  import { ta, tb, tc, tf, tk } from '../kit/i18n';
  import Info from '../kit/Info.svelte';
  import { readerCode } from '../kit/reader';
  import { Shelf } from '../kit/shelf.svelte';
  import SteelControls from '../kit/SteelControls.svelte';
  import Studio from '../kit/Studio.svelte';
  import { fixed, mass, metres, millimetres, moment, percent, quantity } from '../kit/units';
  import { UrlState } from '../kit/url-state.svelte';
  import Verdict from '../kit/Verdict.svelte';
  import { portalForEditor } from './editor';
  import PortalStage, { type View } from './PortalStage.svelte';
  import { FACTORED, MARGIN, SAG, SWAY, pickPortal, portalBuckling, solvePortal, useOf } from './solve';
  import { LIMITS, SCHEMA, defaultState, settle, widen, type PortalState } from './state';
  import { lengthOf, variantsOf, type Variant } from './variants';

  let { id }: { id: string } = $props();
  const url = new UrlState<PortalState>(SCHEMA, defaultState(readerCode()), { settle, always: ['code'] });
  const s = $derived(url.now);
  let view = $state<View>('moment');
  const engine = $derived(engineState.solver);
  const shelf = new Shelf();
  $effect(() => shelf.ask(s.code, 'beam'));
  const sections = $derived(shelf.of(s.code, 'beam'));

  const by = $derived(sections?.[0] ?? null);
  const rough = $derived(engine && by ? solvePortal(engine, s, by) : null);
  const factor = $derived(engine && by ? portalBuckling(engine, s, by) : null);
  const lightest = $derived(engine && rough && factor !== null && by && sections ? pickPortal(engine, s, rough, factor, by, sections) : null);
  const named = $derived(s.section ? sections?.find(c => c.name === s.section) ?? null : null);
  const shown = $derived<Section | null>(named ?? lightest ?? sections?.at(-1) ?? null);
  const r = $derived(rough && shown ? (shown === by ? rough : solvePortal(engine!, s, shown)) : null);
  const use = $derived(r && shown && by && factor !== null ? useOf(s, r, factor * shown.i / by.i, shown, shown) : null);

  const finder = new Background<{ key: string; variants: Variant[] }>();
  const task = $derived(JSON.stringify([{ ...s, section: '' }, sections?.length]));
  $effect(() => {
    const now = s, key = task, all = sections, run = engine;
    if (run && all) finder.run(key, function* () { return { key, variants: yield* variantsOf(run, now, all) }; });
  });
  $effect(() => () => finder.cancel());
  const current = $derived(finder.value?.key === task);

  const working = $derived(WORKING * STEEL[s.code].beam.fy);
  const worst = $derived(use?.worst ?? 0);
  const governs = $derived(!use ? 'strength' : use.worst === MARGIN / use.margin ? 'buckling' : use.worst === use.strength ? 'strength' : use.worst === use.sway ? 'sway' : 'sag');
  const total = $derived(r ? r.total + s.wind : 0);
  const level = $derived(!use || !r ? 'waiting' : total === 0 ? 'idle' : !named && !lightest ? 'none' : worst > 1 + 1e-9 ? governs : named && lightest && lightest.mass < named.mass * 0.999 ? 'spare' : 'good');
  const tone = $derived(level === 'good' ? 'good' : level === 'waiting' || level === 'idle' ? 'wait' : level === 'spare' ? 'fair' : 'bad');
  const steel = $derived(shown ? shown.mass * lengthOf(s) : 0);
  const words = $derived.by((): [string, string] => {
    if (level === 'waiting') return [tf('waiting.title'), tb('waiting.text')];
    if (level === 'spare') return [tk('studio.spare.title'), tk('studio.spare.text', { lighter: shortName(lightest!), kg: mass((named!.mass - lightest!.mass) * lengthOf(s)) })];
    return [tf(`${level}.title`), tf(`${level}.text`, {
      profile: shown ? shortName(shown) : '', what: tf(`governs.${governs}`), stress: quantity(use!.stress), limit: quantity(working),
      sway: millimetres(Math.abs(r!.sway)), swayLimit: millimetres(SWAY * s.height), sag: millimetres(r!.sag), sagLimit: millimetres(SAG * s.span), margin: fixed(use!.margin * FACTORED, 1), needed: fixed(MARGIN * FACTORED, 1),
    })];
  });
  const place = $derived.by(() => {
    if (!r) return '';
    const { x, z } = r.peak, e = 1e-6 * s.span;
    return z < e ? tf('at.base') : z < s.height - e ? tf('at.column') : x < e || x > s.span - e ? tf('at.eave') : s.rise > 0 && Math.abs(x - s.span / 2) < e ? tf('at.ridge') : tf('at.beam', { x: metres(x) });
  });

  const link = $derived.by(() => {
    if (!r || !shown) return null;
    const { model, options } = portalForEditor(s, shown);
    return editorLink(model, tBatch(`tools.${id}`), options);
  });
  const set = (patch: Partial<PortalState>) => url.set(patch);
  const rest = () => url.commit();
  const pick = (patch: Partial<PortalState>) => { set(patch); rest(); };
  const range = (key: 'span' | 'height' | 'load' | 'wind') => ({ min: LIMITS[key][0], max: LIMITS[key][1], step: LIMITS[key][2] });
</script>

<Studio {id} state={url} pending={!use || !current} editor={link}>
  {#snippet verdict()}
    <Verdict {tone} {level} score={use ? Math.round(100 * Math.min(worst, 9.99)) : null} scoreText={use ? percent(Math.min(worst, 9.99)) : undefined} label={tk('studio.inUse')} about={tk('studio.about.use')} title={words[0]} text={words[1]}
      action={named && lightest && level !== 'good' && level !== 'waiting' ? tk('studio.useThis', { what: shortName(lightest) }) : null} onaction={() => pick({ section: '' })} />
  {/snippet}
  {#snippet stage()}
    <div class="toolbar">
      <Choice label={ta('view')} hideLabel value={view} options={[{ id: 'moment', label: tb('moment') }, { id: 'moved', label: tb('deflection') }]} onchange={v => (view = v)} testid="portal-view" />
    </div>
    <PortalStage {s} {r} {view} {badge} onset={set} onhold={() => url.hold()} onrest={rest} />
    <p class="hint">{tf('hint')}</p>
    <dl class="readouts">
      <div><dt>{tb('peak')}</dt><dd data-testid="portal-moment">{r ? moment(Math.abs(r.peak.m)) : '–'}</dd><small>{r ? place : ' '}</small></div>
      <div><dt>{tf('sway')}</dt><dd class:bad={use && use.sway > 1} data-testid="portal-sway">{r ? millimetres(Math.abs(r.sway)) : '–'}</dd><small>{tk('studio.max', { v: millimetres(SWAY * s.height) })}</small></div>
      <div><dt>{tf('sag')}</dt><dd class:bad={use && use.sag > 1} data-testid="portal-sag">{r ? millimetres(r.sag) : '–'}</dd><small>{tk('studio.max', { v: millimetres(SAG * s.span) })}</small></div>
      <div><dt>{ta('buckling')} <Info label={ta('buckling')}>{tf('about.buckling')}</Info></dt><dd class:bad={use && use.margin < MARGIN} data-testid="portal-buckling">{!use ? '–' : use.margin * FACTORED > 99 ? '> × 99' : `× ${fixed(use.margin * FACTORED, 1)}`}</dd><small>{ta('atLeast', { v: fixed(MARGIN * FACTORED, 1) })}</small></div>
      <div><dt>{tb('profile')}</dt><dd data-testid="portal-profile">{shown ? shortName(shown) : '–'}</dd><small>{use ? `${Number.isFinite(use.stress) ? quantity(use.stress) : '∞'} MPa · ${mass(steel)}` : ' '}</small></div>
    </dl>
    <div class="variants" class:stale={!current}>
      <h2>{tf('if')}</h2>
      {#each finder.value?.variants ?? [] as v (v.key)}
        <button type="button" class="act" onclick={() => pick({ ...v.patch, section: '' })} data-testid={`variant-${v.key}`}><span>{tf(`if.${v.key}`)}</span><b>{v.section ? `${shortName(v.section)} · ${mass(v.mass)}` : tf('if.none')}</b>
          {#if v.section && lightest}{@const saves = 1 - v.mass / (lightest.mass * lengthOf(s))}{#if Math.abs(saves) >= 0.005}<em class:less={saves > 0}>{saves > 0 ? '−' : '+'}{percent(Math.abs(saves))}</em>{/if}{/if}</button>
      {/each}
    </div>
  {/snippet}
  {#snippet controls()}
    <div class="group">
      <h2>{tf('frame')}</h2>
      <Field label={tc('span')} value={s.span} {...range('span')} unit="m" onchange={v => set(widen(s, v))} onrest={rest} testid="field-span" />
      <Field label={tf('height')} value={s.height} {...range('height')} unit="m" onchange={height => set({ height })} onrest={rest} testid="field-height" />
      <Field label={tf('rise')} value={s.rise} min={0} max={LIMITS.rise[1] * s.span} step={0.05} unit="m" onchange={rise => set({ rise })} onrest={rest} testid="field-rise" />
      <Choice label={tf('bases')} value={s.bases} options={(['pinned', 'fixed'] as const).map(id => ({ id, label: tf(`bases.${id}`) }))} onchange={bases => pick({ bases })} testid="portal-bases" />
    </div>
    <div class="group">
      <h2>{tb('loads')}</h2>
      <Field label={tc('dead')} value={s.dead} {...range('load')} unit="kN/m" onchange={dead => set({ dead })} onrest={rest} testid="field-dead">{#snippet about()}{tf('about.loads')}{/snippet}</Field>
      <Field label={tc('live')} value={s.live} {...range('load')} unit="kN/m" onchange={live => set({ live })} onrest={rest} testid="field-live" />
      <Field label={tf('wind')} value={s.wind} {...range('wind')} unit="kN" onchange={wind => set({ wind })} onrest={rest} testid="field-wind">{#snippet about()}{tf('about.wind')}{/snippet}</Field>
    </div>
    <div class="group"><SteelControls title={tb('profile')} about={tf('about.profile')} form="beam" code={s.code} name={s.section} section={shown} sections={sections ?? []} onset={set} onrest={rest} /></div>
  {/snippet}
  {#snippet below()}<details><summary>{tb('method')}</summary><div><p>{tf('method.text')}</p></div></details>{/snippet}
</Studio>
{#snippet badge()}{#if use}<span class="pulse tone-{tone}" aria-hidden="true">{percent(Math.min(worst, 9.99))}{shown ? ` · ${shortName(shown)}` : ''}</span>{/if}{/snippet}

<style>
  .variants { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; padding: .6rem .8rem; border-top: 1px solid var(--hair); }
  .variants h2 { font: 500 .9375rem var(--st-sans, sans-serif); margin: 0 .3rem 0 0; }
  .variants button { flex-wrap: wrap; gap: .1rem .6rem; text-align: left; }
  .variants span { color: var(--fg-2); }
  .variants b { font-weight: 500; }
  .variants em { font-style: normal; color: var(--st-warn); }
  .variants em.less { color: var(--st-ok); }
</style>
