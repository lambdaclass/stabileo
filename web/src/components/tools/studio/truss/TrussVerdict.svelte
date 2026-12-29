<script lang="ts">
  import Dial from '../kit/Dial.svelte';
  import Info from '../kit/Info.svelte';
  import { mass, metres, millimetres, percent } from '../kit/units';
  import { tk, ts } from '../kit/i18n';
  import type { Assessment, Refusal } from './assess';
  import type { Candidate } from './search';
  import type { Level } from './verdict';

  let { a, refusal, level, score, best, own, stale, ontry }: {
    a: Assessment | null; refusal: Refusal | null; level: Level | null; score: number | null; best: Candidate | null; own: boolean; stale: boolean; ontry: () => void;
  } = $props();
  const problem = $derived(refusal && (refusal.mechanism ? 'mechanism' : refusal.invalid));
  const tone = $derived(problem || level === 'fails' || level === 'sags' ? 'bad' : level === 'good' ? 'good' : level ? 'fair' : 'wait');
  const words = $derived.by(() => {
    if (problem) return [ts(`${problem}.title`), ts(`${problem}.text`)];
    if (!a || !level) return [ts('waiting'), ts('waiting.text')];
    const less = best ? percent(1 - best.mass / a.mass) : '';
    return [ts(`${level}.title`), ts(`${level}.text`, { less, sag: millimetres(a.sag), limit: millimetres(a.sagLimit), percent: percent(a.utilisation) })];
  });
  const sound = $derived(level !== null && !problem && level !== 'fails' && level !== 'sags');
</script>

<div class="verdict tone-{tone}" data-testid="studio-verdict" data-level={problem ?? level ?? 'waiting'}>
  <div class:stale><Dial score={sound ? score : null} label={ts('score')} /></div>
  <div>
    <h2>{words[0]} <Info label={ts('score')}>{ts('about.score')}</Info></h2>
    <p>{words[1]}
      {#if best && a && !own}<span class="offer">{ts('lightest', { shape: ts(`shape.${best.shape}`), height: metres(best.height), mass: mass(best.mass) })} <button type="button" onclick={ontry} data-testid="truss-try">{tk('studio.tryIt')}</button></span>
      {:else if sound && own}<span class="offer">{ts('yours')}</span>{/if}</p>
  </div>
</div>

<style>
  .offer { color: var(--fg-2); }
</style>
