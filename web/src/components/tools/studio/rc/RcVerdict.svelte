<script lang="ts">
  import Dial from '../kit/Dial.svelte';
  import Info from '../kit/Info.svelte';
  import { fixed, percent } from '../kit/units';
  import { tc, tk } from '../kit/i18n';
  import type { Check } from './checks';
  import type { Level, Priced } from './sweep';

  let { level, score, worst, best, cost, h, usual, chosen, member, crushed = null, onbest, onusual }: {
    level: Level | null; score: number | null; worst: Check | null; best: Priced | null; cost: number | null; h: number;
    /** Whether the automatic bars hold at this depth, and whether the reader chose the ones shown. */
    usual: boolean; chosen: boolean; member: 'beam' | 'column';
    /** The largest compression a column takes, when the load is past it. */
    crushed?: string | null; onbest: () => void; onusual: () => void;
  } = $props();
  const tone = $derived(!level ? 'wait' : level === 'good' ? 'good' : level === 'fails' ? 'bad' : 'fair');
  const cm = $derived(best ? `${fixed(best.h * 100, 0)} cm` : '');
  const title = $derived(!level ? tc('waiting') : level === 'fails' && worst ? tc('fails.title', { what: tc(`topic.${worst.topic}`) }) : tc(`${level}.title`));
  const text = $derived(!level ? tc('waiting.text') : level === 'fails' && worst ? (crushed ? tc('fail.crushed', { most: crushed }) : tc(`fail.${worst.topic}${worst.topic === 'brittle' && member === 'column' ? '.column' : ''}`)) : level === 'good' ? tc('good.text') : '');
  const offer = $derived.by(() => {
    if (!level) return null;
    if (level === 'fails') return chosen && usual ? { text: tc('fix.auto'), act: onusual } : best && best.h !== h ? { text: tc('fix', { h: cm }), act: onbest } : best ? null : { text: tc('none'), act: null };
    return level !== 'good' && best && cost ? { text: tc('saves', { h: cm, less: percent(1 - best.cost / cost) }), act: onbest } : null;
  });
</script>

<div class="verdict tone-{tone}" data-testid="studio-verdict" data-level={level ?? 'waiting'} data-topic={level === 'fails' ? worst?.topic : undefined}>
  <Dial score={level === 'fails' ? 0 : score} label={tc('score')} />
  <div><h2>{title} <Info label={tc('score')}>{tc('about.score')}</Info></h2><p>{text}{#if offer}{text ? ' ' : ''}{offer.text}{#if offer.act} <button type="button" onclick={offer.act} data-testid="rc-try">{tk('studio.tryIt')}</button>{/if}{/if}</p></div>
</div>
