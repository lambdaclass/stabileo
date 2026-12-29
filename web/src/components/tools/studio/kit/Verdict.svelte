<script lang="ts">
  import Dial from './Dial.svelte';
  import Info from './Info.svelte';

  let { tone, level, score, scoreText, label, about, title, text, action, onaction, stale = false }: {
    tone: 'good' | 'fair' | 'bad' | 'wait'; level: string;
    /** From 0 to 100 on the dial, which writes `scoreText` when there is one. */
    score: number | null; scoreText?: string; label: string; about: string;
    title: string; text: string; /** What a button beside the text offers to do. */ action?: string | null; onaction?: () => void; stale?: boolean;
  } = $props();
</script>

<div class="verdict tone-{tone}" data-testid="studio-verdict" data-level={level}>
  <div class:stale><Dial {score} text={scoreText} {label} /></div>
  <div>
    <h2>{title} <Info {label}>{about}</Info></h2>
    <p>{text} {#if action}<button type="button" onclick={onaction} data-testid="studio-take">{action}</button>{/if}</p>
  </div>
</div>
