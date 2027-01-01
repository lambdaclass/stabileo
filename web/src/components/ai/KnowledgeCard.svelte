<script lang="ts">
  import { t, tp, i18n } from '../../lib/i18n';
  import { te } from '../../lib/i18n/engine-text';
  import type { Knowledge } from '../../lib/ai/knowledge/alternatives';
  import type { KnowledgeBrief, KnowledgeChoice } from '../../lib/ai/knowledge/brief';
  import { buildsLines, hypothesisLines, referenceLine, unmodelledLines } from '../../lib/ai/knowledge/card-text';

  let {
    brief,
    knowledge,
    chosen = null,
    busy = false,
    estimate,
    onChoose,
  }: {
    brief: KnowledgeBrief;
    knowledge: Knowledge;
    /** The option taken: the card no longer offers the others. */
    chosen?: KnowledgeChoice | null;
    busy?: boolean;
    /** What an option costs beyond the draft itself: seconds of computing, or tokens of another AI call. */
    estimate: (c: KnowledgeChoice) => { seconds?: number; options?: number; tokens?: number } | null;
    onChoose: (c: KnowledgeChoice) => void;
  } = $props();

  let confirming = $state<KnowledgeChoice | null>(null);
  const studied = $derived(knowledge.atlas.inDomain);
  const reference = $derived(referenceLine(knowledge));
  const builds = $derived(buildsLines(brief, knowledge));
  const CHOICES: KnowledgeChoice[] = ['use', 'compare', 'optimize', 'explore', 'plain'];
  const WARN: Record<string, string> = {
    'steel.truss.bottom.bracing': 'knowledge.warn.bottomBracing',
    'steel.truss.suction.typology': 'knowledge.warn.suction',
    'steel.truss.transport.depth': 'knowledge.warn.transport',
    'steel.shed.joints': 'knowledge.warn.joints',
  };

  function choose(c: KnowledgeChoice) {
    if (busy || chosen) return;
    if (estimate(c) && confirming !== c) { confirming = c; return; }
    confirming = null;
    onChoose(c);
  }

  function costLine(c: KnowledgeChoice): string {
    const e = estimate(c);
    if (!e) return '';
    if (e.tokens !== undefined) return tp('knowledge.confirmTokens', { tokens: e.tokens.toLocaleString(i18n.locale) });
    return tp('knowledge.confirmCompute', { n: e.options ?? knowledge.alternatives.length, seconds: e.seconds ?? 0 });
  }
</script>

<div class="knowledge" class:settled={!!chosen} data-testid="ai-knowledge">
  <p class="notice" data-testid="ai-knowledge-notice">{studied ? t('knowledge.notice') : t('knowledge.noticeOutside')}</p>
  {#if reference}
    <p class="line" data-testid="ai-knowledge-studied">{reference.text}{#if reference.readOnly}<span data-testid="ai-knowledge-readonly">{' '}{t('knowledge.readOnly')}</span>{/if}</p>
  {:else if !knowledge.atlas.inDomain}
    <p class="line muted" data-testid="ai-knowledge-outside">{tp('knowledge.outside', { reasons: knowledge.atlas.reasons.map(te).join('; ') })}</p>
  {/if}
  {#each builds as line, i (i)}
    <p class="line" class:builds={i === 0} data-testid={i === 0 ? 'ai-knowledge-builds' : 'ai-knowledge-builds-note'}>{line}</p>
  {/each}
  {#each unmodelledLines(brief, knowledge) as line (line)}<p class="line warn" data-testid="ai-knowledge-unmodelled">{line}</p>{/each}
  {#each knowledge.warnings ?? [] as w (w)}
    {#if WARN[w]}<p class="line warn" data-testid="ai-knowledge-warning">{t(WARN[w])}</p>{/if}
  {/each}
  <p class="line muted">{tp('knowledge.objective', { objective: t(`knowledge.objective.${brief.objective}`) })}</p>
  {#if !chosen}
    <div class="choices">
      {#each CHOICES as c (c)}
        <button type="button" class="choice" class:primary={c === 'use'} disabled={busy} onclick={() => choose(c)} data-testid="ai-knowledge-{c}">{t(`knowledge.choice.${c}`)}</button>
        {#if confirming === c}
          <div class="confirm" data-testid="ai-knowledge-confirm">
            <span>{costLine(c)}</span>
            <button type="button" class="yes" onclick={() => choose(c)} data-testid="ai-knowledge-confirm-yes">{t('knowledge.yes')}</button>
            <button type="button" class="no" onclick={() => (confirming = null)}>{t('knowledge.no')}</button>
          </div>
        {/if}
      {/each}
    </div>
  {:else}
    <p class="line" data-testid="ai-knowledge-chosen">{t(`knowledge.choice.${chosen}`)}</p>
  {/if}
  {#if knowledge.basis?.startingPoint}<p class="line warn" data-testid="ai-knowledge-start">{tp('knowledge.basis.startingPoint', knowledge.basis.startingPoint)}</p>{/if}
  {#each hypothesisLines(brief, knowledge) as line (line)}<p class="line warn" data-testid="ai-knowledge-hypothesis">{line}</p>{/each}
  <p class="hint">{t('knowledge.experimental')}</p>
</div>

<style>
  .knowledge { align-self: stretch; display: flex; flex-direction: column; gap: 0.4rem; margin-top: 0.3rem; padding: 0.55rem 0.65rem; border: 1px solid var(--st-hair-strong); border-radius: 6px; background: var(--st-surface-2); font-size: 0.7rem; color: var(--st-text); }
  .knowledge.settled { border-color: var(--st-hair); background: none; }
  .notice { margin: 0; font-weight: 500; }
  .line { margin: 0; color: var(--st-text-2); font-variant-numeric: tabular-nums; }
  .builds { color: var(--st-text); }
  .muted { color: var(--st-text-3); }
  .warn { color: var(--st-warn); }
  .choices { display: flex; flex-direction: column; gap: 0.25rem; }
  .choice { text-align: left; padding: 0.3rem 0.55rem; font: inherit; border-radius: 5px; border: 1px solid var(--st-hair-strong); background: none; color: var(--st-text-2); cursor: pointer; min-height: 28px; }
  .choice:hover:not(:disabled) { color: var(--st-text); border-color: var(--st-text-3); }
  .choice.primary { font-weight: 600; border-color: var(--st-accent-fill); background: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .choice.primary:hover:not(:disabled) { background: var(--st-accent-fill-hover); border-color: var(--st-accent-fill-hover); color: var(--st-text-on-accent); }
  .choice:disabled { cursor: default; opacity: 0.6; }
  .confirm { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; padding: 0.3rem 0.45rem; border-radius: 5px; background: var(--st-warn-bg); color: var(--st-text); }
  .confirm span { flex: 1 1 12rem; }
  .yes, .no { padding: 0.2rem 0.55rem; font: inherit; border-radius: 4px; border: 1px solid var(--st-hair-strong); background: var(--st-surface); color: var(--st-text); cursor: pointer; }
  .hint { margin: 0; font-size: 0.58rem; color: var(--st-text-3); }
  @media (pointer: coarse) { .choice, .yes, .no { min-height: 44px; } }
</style>
