<script lang="ts">
  import { holdPrerender } from '../../../../lib/prerender-hold';
  import { tBatch } from '../../batch-i18n';
  import { Background } from '../kit/background.svelte';
  import { STEEL, loadSections, shortName, type CodeId, type Section } from '../kit/catalog';
  import Choice from '../kit/Choice.svelte';
  import Dial from '../kit/Dial.svelte';
  import { editorLink, profileOf, steelOf } from '../kit/editor.svelte';
  import { engineState } from '../kit/engine.svelte';
  import Info from '../kit/Info.svelte';
  import { readerCode } from '../kit/reader';
  import Studio from '../kit/Studio.svelte';
  import { fixed, force, mass, metres, moment, percent, quantity } from '../kit/units';
  import { UrlState } from '../kit/url-state.svelte';
  import ArchControls from './ArchControls.svelte';
  import ArchStage, { type View } from './ArchStage.svelte';
  import { SAFETY, WORKING, pickTube, straightBeam } from './pick';
  import { MASONRY, SEGMENTS, archBuckling, solveArch, type ArchResult } from './solve';
  import { SCHEMA, defaultState, settle, type ArchState } from './state';
  import { archAction, levelOf } from './verdict';
  import { ta } from '../kit/i18n';

  let { id }: { id: string } = $props();
  const url = new UrlState<ArchState>(SCHEMA, defaultState(readerCode()), { settle, always: ['code'] });
  const s = $derived(url.now);
  let picked = $state<View | null>(null);
  const view = $derived<View>(picked ?? (s.build === 'masonry' ? 'thrust' : 'moment'));

  let shelf = $state.raw<{ code: CodeId; tubes: Section[]; beams: Section[] } | null>(null);
  $effect(() => {
    const { code } = s;
    if (shelf?.code === code) return;
    let live = true;
    void holdPrerender(Promise.all([loadSections(code, 'round'), loadSections(code, 'beam')]).then(([tubes, beams]) => {
      const light = (list: Section[]) => [...list].sort((a, b) => a.mass - b.mass);
      if (live) shelf = { code, tubes: light(tubes), beams: light(beams) };
    }));
    return () => { live = false; };
  });
  const stock = $derived(shelf?.code === s.code ? shelf : null);
  const answer = $derived.by(() => {
    if (!stock) return null;
    const named = s.section ? stock.tubes.find(c => c.name === s.section) : undefined;
    if (s.build === 'masonry') return { section: stock.tubes[0], result: solveArch(null, s, stock.tubes[0]) };
    return named ? { section: named, result: solveArch(null, s, named) } : pickTube(s, stock.tubes);
  });

  const finder = new Background<{ key: string; result: ArchResult; factor: number | null }>();
  const task = $derived(JSON.stringify([s, answer?.section.name]));
  $effect(() => {
    const engine = engineState.solver, now = answer, key = task, state = s;
    if (!engine || !now) return;
    finder.run(key, function* () {
      const result = solveArch(engine, state, now.section);
      yield;
      return { key, result, factor: state.build === 'steel' ? yield* archBuckling(engine, result.model) : null };
    });
  });
  $effect(() => () => finder.cancel());
  const current = $derived(finder.value?.key === task);
  const r = $derived(current ? finder.value!.result : answer?.result ?? null);
  const buckling = $derived(finder.value?.factor ?? null);
  const action = $derived(r ? archAction(r) : null);
  const level = $derived(r && answer ? levelOf(s, r, answer.section, current ? buckling : null) : null);
  const tone = $derived(!level ? 'wait' : level === 'pure' ? 'good' : level === 'mixed' || level === 'beam' ? 'fair' : 'bad');
  const words = $derived.by(() => {
    if (!r || !level || !answer) return [ta('waiting'), ta('waiting.text')];
    const away = r.horizontal > 0 ? metres(Math.abs(r.bending.m) / r.horizontal) : '';
    return [ta(`${level}.title`), ta(`${level}.text`, {
      beam: moment(r.beamMoment), arch: moment(Math.abs(r.bending.m)), e: away, share: percent(r.eccentricity),
      stress: quantity(r.stress), limit: quantity(WORKING * STEEL[s.code].round.fy), factor: fixed(buckling ?? 0, 1), safety: fixed(SAFETY, 1),
    })];
  });
  const weight = $derived(!r || !answer ? 0 : s.build === 'steel' ? answer.section.mass * r.length + (r.tie ? r.tie.area * 7850 * s.span : 0) : MASONRY.weight * s.thickness * r.length * 1000 / 9.80665);
  const straight = $derived(r && stock && s.build === 'steel' ? straightBeam(s, r, stock.beams) : null);
  const link = $derived.by(() => {
    if (!r || !answer) return null;
    const steel = STEEL[s.code].round, { section } = answer;
    const own = s.build === 'steel' ? { sections: new Map([[1, profileOf(section)]]), materials: new Map([[1, { ...steelOf(steel, section), rho: 0 }], [2, { name: steel.grade, rho: 0, fy: steel.fy, fu: steel.fu }]]) } : {};
    return editorLink(r.model, tBatch(`tools.${id}`), own);
  });
  const set = (patch: Partial<ArchState>) => url.set(patch);
  const rest = () => url.commit();
  const LEGEND = $derived([['thrustLine', 'var(--st-provisional)'], ...(s.build === 'masonry' ? [['middle', 'var(--st-ok)']] : []), ...(view === 'moment' ? [['momentLine', 'var(--st-tension)']] : view === 'axial' ? [['axialLine', 'var(--dev)']] : view === 'moved' ? [['show.moved', 'var(--st-ok)']] : [])]);
</script>

<Studio {id} state={url} pending={!r || !current} editor={link}>
  {#snippet verdict()}
    <div class="verdict tone-{tone}" data-testid="studio-verdict" data-level={level ?? 'waiting'}>
      <Dial score={action} label={ta('score')} />
      <div><h2>{words[0]} <Info label={ta('score')}>{ta('about.score')}</Info></h2><p>{words[1]}</p></div>
    </div>
  {/snippet}
  {#snippet stage()}
    <div class="toolbar">
      <Choice label={ta('view')} hideLabel value={view} options={(['thrust', 'moment', 'axial', 'moved'] as const).map(id => ({ id, label: ta(`show.${id}`) }))} onchange={v => (picked = v)} testid="arch-view" />
      <span class="legend">{#each LEGEND as [key, colour] (key)}<span><i style:--c={colour}></i>{ta(key)}</span>{/each}</span>
    </div>
    <ArchStage {s} {r} {view} {badge} onset={set} onhold={() => url.hold()} onrest={rest} />
    <p class="hint">{ta('hint')}</p>
    <dl class="readouts">
      <div><dt>{ta('thrust')} <Info label={ta('thrust')}>{ta('about.thrust')}</Info></dt><dd data-testid="arch-thrust-value">{r ? force(r.horizontal) : '–'}</dd><small>{r?.tie ? ta('tie', { area: fixed(r.tie.area * 1e4, 1) }) : ta('thrust.ground')}</small></div>
      <div><dt>{ta('moment')}</dt><dd data-testid="arch-moment">{r ? moment(Math.abs(r.bending.m)) : '–'}</dd><small>{r ? ta('moment.beam', { m: moment(r.beamMoment) }) : ' '}</small></div>
      <div><dt>{ta('axial')}</dt><dd data-testid="arch-axial">{r ? force(r.axial.n) : '–'}</dd><small>{r ? `${quantity(r.stress)} MPa` : ' '}</small></div>
      {#if s.build === 'steel'}
        <div class:stale={!current}><dt>{ta('buckling')}</dt><dd class:bad={level === 'buckles'} data-testid="arch-buckling">{buckling === null ? '–' : `× ${fixed(buckling, 1)}`}</dd><small>{ta('atLeast', { v: fixed(SAFETY, 1) })}</small></div>
        <div><dt>{ta('tube')}</dt><dd data-testid="arch-tube">{answer ? shortName(answer.section) : '–'}</dd><small>{r ? mass(weight) : ' '}</small></div>
      {:else}
        <div><dt>{ta('eccentricity')}</dt><dd class:bad={r && r.eccentricity > 1 / 6} data-testid="arch-eccentricity">{r ? (Number.isFinite(r.eccentricity) ? percent(r.eccentricity) : '∞') : '–'}</dd><small>{ta('third')}</small></div>
      {/if}
    </dl>
  {/snippet}
  {#snippet controls()}<ArchControls {s} sections={stock?.tubes ?? []} section={answer?.section ?? null} onset={set} onrest={rest} />{/snippet}
  {#snippet below()}
    {#if r && s.build === 'steel'}<details open><summary>{ta('compare')}</summary><div><p data-testid="arch-compare">{straight ? ta('compare.text', { beam: shortName(straight), beamMass: mass(straight.mass * s.span), mass: mass(weight) }) : ta('compare.none', { mass: mass(weight) })}</p></div></details>{/if}
    <details><summary>{ta('method')}</summary><div><p>{s.build === 'steel' ? ta('method.steel', { n: SEGMENTS }) : ta('method.masonry', { weight: MASONRY.weight })}</p></div></details>
  {/snippet}
</Studio>
{#snippet badge()}{#if r}<span class="pulse tone-{tone}" aria-hidden="true">H {force(r.horizontal)}{answer && s.build === 'steel' ? ` · ${shortName(answer.section)}` : ''}</span>{/if}{/snippet}
