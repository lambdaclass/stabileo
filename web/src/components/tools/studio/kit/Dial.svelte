<script lang="ts">
  let { score, label, text }: { score: number | null; label: string; /** Written instead of the score. */ text?: string } = $props();
  const R = 27, TURN = 2 * Math.PI * R;
</script>

<div class="dial" role="img" aria-label={`${label}: ${text ?? `${score ?? '…'}/100`}`}>
  <svg viewBox="0 0 68 68" width="68" height="68" aria-hidden="true">
    <circle cx="34" cy="34" r={R} class="rim" />
    <circle cx="34" cy="34" r={R} class="arc" stroke-dasharray="{TURN * Math.min(100, score ?? 0) / 100} {TURN}" transform="rotate(-90 34 34)" />
    <text x="34" y="41" text-anchor="middle" data-testid="studio-score" class:long={(text ?? '').length > 4}>{text ?? score ?? '…'}</text>
  </svg>
  <span>{label}</span>
</div>

<style>
  .dial { display: grid; justify-items: center; gap: .1rem; font-size: .75rem; color: var(--fg-2); }
  span { max-width: 6.2rem; text-align: center; line-height: 1.25; }
  circle { fill: none; stroke-width: 6; }
  .rim { stroke: var(--track); }
  .arc { stroke: var(--tone, var(--fg-2)); stroke-linecap: butt; transition: stroke-dasharray .2s; }
  text { fill: var(--fg); font: 600 20px var(--lp-display); }
  .long { font-size: 15px; }
  @media (prefers-reduced-motion: reduce) { .arc { transition: none; } }
</style>
