<script lang="ts">
  import { i18n, t } from '../../../lib/i18n';
  import { heldStatus } from '../../../lib/store/combination-gaps.svelte';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import { localizeCriterion } from '../../../lib/rc-sheets/criteria';
  import { shortName } from '../../../lib/rc-sheets/governing';
  import type { LevelCard } from '../../../lib/rc-sheets/level-card';

  let { card }: { card: LevelCard } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  const governs = $derived(card.reading.governs);
  const ratio = $derived(governs?.check.ratio);
</script>

<div class="card st-{heldStatus(card.status)}" role="status" data-testid="rc-map-card">
  <p class="head"><i></i><b>{card.name}</b> <span>{card.size}</span></p>
  {#if card.bars}<p class="mono">{card.bars}</p>{/if}
  {#if governs}<p>{t(shortName(governs.check.label))}{#if governs.member}&nbsp;· {governs.member}{/if}{#if ratio !== undefined && Number.isFinite(ratio)}&nbsp;<b class="mono" class:bad={!governs.check.ok}>{fmt(ratio * 100, 0)} %</b>{/if}{#if governs.check.clause && governs.check.clause !== '—'}&nbsp;<span>{localizeCriterion(governs.check.clause, t)}</span>{/if}</p>{/if}
  <p><span>{t(`rcSheets.status.${heldStatus(card.status)}`)}</span></p>
</div>

<style>
  .card { position: absolute; left: 8px; top: 8px; max-width: min(19rem, calc(100% - 60px)); padding: 7px 10px; border: 1px solid var(--st-hair); border-radius: 6px; background: color-mix(in srgb, var(--st-surface-2) 95%, transparent); color: var(--st-text); font-size: 0.72rem; pointer-events: none; }
  p { margin: 0; line-height: 1.45; overflow-wrap: anywhere; }
  .head { font-size: 0.78rem; }
  span { color: var(--st-text-2); }
  .mono { font-family: var(--st-mono); }
  .bad { color: var(--st-danger); }
  i { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 5px; background: var(--c); }
  .st-ok { --c: var(--st-ok); }
  .st-held { --c: var(--st-warn); }
  .st-warn { --c: var(--st-text-2); }
  .st-fail { --c: var(--st-danger); }
  .st-none { --c: var(--st-text-3); }
</style>
