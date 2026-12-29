<script lang="ts">
  import { tBatch } from '../../batch-i18n';
  import { beamModel } from '../beam/solve';
  import { Background } from '../kit/background.svelte';
  import { STEEL, shortName } from '../kit/catalog';
  import { editorLink, profileOf, steelOf } from '../kit/editor.svelte';
  import { engineState } from '../kit/engine.svelte';
  import { tb, ti } from '../kit/i18n';
  import { calm, readerCode } from '../kit/reader';
  import { Shelf } from '../kit/shelf.svelte';
  import Studio from '../kit/Studio.svelte';
  import { force, mass, metres, moment, percent, quantity } from '../kit/units';
  import { UrlState } from '../kit/url-state.svelte';
  import Verdict from '../kit/Verdict.svelte';
  import { crossed, envelopeOf, pickCrossing, type Envelope } from './envelope';
  import InfluenceControls from './InfluenceControls.svelte';
  import InfluenceStage from './InfluenceStage.svelte';
  import { areaOf, effectOf, influenceLine, worstOf } from './line';
  import { SCHEMA, defaultState, settle, track, type InfluenceState } from './state';

  let { id }: { id: string } = $props();
  const url = new UrlState<InfluenceState>(SCHEMA, defaultState(readerCode()), { settle, always: ['code'] });
  const s = $derived(url.now);
  const engine = $derived(engineState.solver);
  const shelf = new Shelf();
  $effect(() => shelf.ask(s.code, 'beam'));
  const sections = $derived(shelf.of(s.code, 'beam'));
  const by = $derived(sections?.[0] ?? null);

  /** What the line depends on, apart from the vehicle, which moves much more often. */
  const place = $derived(JSON.stringify([s.length, s.supports, s.effect, s.effect === 'reaction' ? s.support : s.at, by?.name, s.code]));
  let solved: { key: string; line: ReturnType<typeof influenceLine> } | null = null;
  const line = $derived.by(() => {
    if (!engine || !by) return null;
    if (solved?.key !== place) solved = { key: place, line: influenceLine(engine, s, by) };
    return solved.line;
  });
  const worst = $derived(line ? worstOf(line, s) : null);

  let driving = $state<number | null>(null);
  const front = $derived(driving ?? s.front);
  const lanes = $derived(line ? [s.lane * areaOf(line, 1), s.lane * areaOf(line, -1)] : [0, 0]);
  /** The vehicle here, with the lane on the side it already is. */
  const now = $derived.by(() => { if (!line) return 0; const v = effectOf(line, s, front); return v + (v === 0 ? 0 : v > 0 ? lanes[0] : lanes[1]); });

  let frame = 0;
  function stop() { cancelAnimationFrame(frame); if (driving !== null) { url.set({ front: Number(driving.toFixed(2)) }); url.commit(); driving = null; } }
  function drive() {
    if (driving !== null) { stop(); return; }
    const [low, high] = track(s), [from, to] = s.back ? [high, low] : [low, high], started = performance.now(), lasts = 5000;
    const step = (at: number) => { const t = (at - started) / lasts; if (t >= 1) { driving = null; return; } driving = from + (to - from) * Math.max(0, t); frame = requestAnimationFrame(step); };
    driving = from; frame = requestAnimationFrame(step);
  }
  $effect(() => () => cancelAnimationFrame(frame));

  const finder = new Background<{ key: string; envelope: Envelope }>();
  const task = $derived(JSON.stringify([s.length, s.supports, s.vehicle, s.axle, s.base, s.vehicle === 'truck' ? null : s.back, s.code, by?.name]));
  $effect(() => {
    const run = engine, ref = by, key = task, state = s;
    if (run && ref) finder.run(key, function* () { return { key, envelope: yield* envelopeOf(run, state, ref) }; });
  });
  $effect(() => () => finder.cancel());
  const current = $derived(finder.value?.key === task);
  const envelope = $derived(finder.value?.envelope ?? null);
  const lightest = $derived(envelope && by && sections ? pickCrossing(s, envelope, by, sections) : null);
  const named = $derived(s.section ? sections?.find(c => c.name === s.section) ?? null : null);
  const shown = $derived(named ?? lightest ?? sections?.at(-1) ?? null);
  const holds = $derived(!!envelope && !!by && !!shown && pickCrossing(s, envelope, by, [shown]) !== null);

  const say = $derived(s.effect === 'moment' ? moment : force);
  const share = $derived(worst && worst.value !== 0 ? Math.min(1, Math.abs(now / worst.value)) : 0);
  const level = $derived(!worst ? 'waiting' : Math.abs(worst.value) < 1e-9 ? 'idle' : share > 0.995 ? 'worst' : 'away');
  const tone = $derived(level === 'worst' ? 'fair' : 'wait');
  const words = $derived.by((): [string, string] => {
    if (level === 'waiting') return [tb('waiting.title'), tb('waiting.text')];
    const values = { share: percent(share), now: say(Math.abs(now)), worst: say(Math.abs(worst!.value)), x: metres(worst!.front), what: s.effect === 'reaction' ? ti('what.reaction', { n: s.support + 1 }) : ti(`what.${s.effect}`, { x: metres(s.at) }) };
    return [ti(`${level}.title`, values), ti(`${level}.text`, values) + (level === 'away' && worst!.back !== s.back ? ` ${ti('turned')}` : '')];
  });
  function take() { if (worst) { stop(); url.commit(); url.set({ front: worst.front, back: worst.back }); url.commit(); } }

  const link = $derived.by(() => {
    if (!shown) return null;
    return editorLink(beamModel(crossed(s, s.front), shown), tBatch(`tools.${id}`), { sections: new Map([[1, profileOf(shown)]]), materials: new Map([[1, steelOf(STEEL[s.code].beam, shown)]]) });
  });
  const set = (patch: Partial<InfluenceState>) => { if (driving !== null) stop(); url.set(patch); };
  const rest = () => url.commit();
</script>

<Studio {id} state={url} pending={!worst || !current} editor={link}>
  {#snippet verdict()}
    <Verdict {tone} {level} score={worst ? Math.round(100 * share) : null} scoreText={worst ? percent(share) : undefined} label={ti('score')} about={ti('about.score')} title={words[0]} text={words[1]} action={level === 'away' ? tb('take') : null} onaction={take} />
  {/snippet}
  {#snippet stage()}
    <div class="toolbar">
      {#if !calm()}<button type="button" class="act" onclick={drive} aria-pressed={driving !== null} data-testid="influence-drive">{ti(driving === null ? 'drive' : 'stop')}</button>{/if}
      {#if s.vehicle === 'truck'}<button type="button" class="act" onclick={() => { set({ back: !s.back }); rest(); }} data-testid="influence-turn">{ti('turn')}</button>{/if}
      <span class="legend"><span><i style:--c="var(--st-provisional)"></i>{ti('line')}</span><span><i style:--c="var(--st-danger)"></i>{ti('mark')}</span><span><i style:--c="var(--st-tension)"></i>{ti('envelope')}</span></span>
    </div>
    <InfluenceStage {s} {line} {front} now={say(Math.abs(now))} worst={worst?.front ?? null} {envelope} {badge} onset={set} onhold={() => url.hold()} onrest={rest} />
    <p class="hint">{ti('hint')}</p>
    <dl class="readouts">
      <div><dt>{ti('now')}</dt><dd data-testid="influence-now">{worst ? say(Math.abs(now)) : '–'}</dd><small>{metres(front)}</small></div>
      <div><dt>{ti('worst')}</dt><dd data-testid="influence-worst">{worst ? say(Math.abs(worst.value)) : '–'}</dd><small>{worst ? metres(worst.front) : ' '}</small></div>
      <div class:stale={!current}><dt>{ti('sagging')}</dt><dd data-testid="influence-high">{envelope ? moment(envelope.high.v) : '–'}</dd><small>{envelope ? tb('at', { x: metres(envelope.high.x) }) : ' '}</small></div>
      <div class:stale={!current}><dt>{ti('hogging')}</dt><dd data-testid="influence-low">{envelope ? moment(-envelope.low.v) : '–'}</dd><small>{envelope && envelope.low.v < 0 ? tb('at', { x: metres(envelope.low.x) }) : ' '}</small></div>
      <div class:stale={!current}><dt>{tb('profile')}</dt><dd class:bad={!!envelope && !holds} data-testid="influence-profile">{shown ? shortName(shown) : '–'}</dd><small>{shown ? (holds ? mass(shown.mass * s.length) : ti('short')) : ' '}</small></div>
    </dl>
  {/snippet}
  {#snippet controls()}<InfluenceControls {s} section={shown} sections={sections ?? []} onset={set} onrest={rest} />{/snippet}
  {#snippet below()}
    <details open><summary>{ti('read')}</summary><div><p>{ti('read.text')}</p></div></details>
    <details><summary>{tb('method')}</summary><div><p>{ti('method.text')}</p>{#if s.lane > 0}<p>{ti('lane')}: {quantity(s.lane)} kN/m → {say(lanes[0])} · {say(lanes[1])}</p>{/if}</div></details>
  {/snippet}
</Studio>
{#snippet badge()}{#if worst}<span class="pulse tone-{tone}" aria-hidden="true">{percent(share)} · {say(Math.abs(now))}</span>{/if}{/snippet}
