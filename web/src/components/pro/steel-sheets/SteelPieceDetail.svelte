<script lang="ts">
  /**
   * One piece opened in place: drawn, with its weight; the profile, which is its design group's
   * and so changes for every piece of the group; the stability assumptions its checks read; and the
   * checks of each of its members with the working, line by line.
   */
  import { num } from '../../../lib/steel-sheets/format';
  import { t, tp } from '../../../lib/i18n';
  import { te } from '../../../lib/i18n/engine-text';
  import type { EngineMessage } from '../../../lib/codes/message';
  import { modelStore, uiStore } from '../../../lib/store';
  import { steelSheets } from '../../../lib/store/steel-sheets.svelte';
  import { pieceName } from '../../../lib/steel-sheets/names';
  import type { SheetPiece, SteelSheet } from '../../../lib/steel-sheets/sheet';
  import type { Proposal } from '../../../lib/steel-sheets/proposals';
  import SteelMemberSheet from '../desk/steel/SteelMemberSheet.svelte';
  import ProSteelLbEditor from '../ProSteelLbEditor.svelte';
  import TensionConnectionEditor from '../steel/TensionConnectionEditor.svelte';
  import AngleCompressionEditor from '../steel/AngleCompressionEditor.svelte';
  import SteelProfilePicker from './SteelProfilePicker.svelte';
  import SteelPieceFigure from './SteelPieceFigure.svelte';
  import SteelBracingEditor from '../steel/SteelBracingEditor.svelte';

  let { piece, sheet, proposal, validated, onleave }: { piece: SheetPiece; sheet: SteelSheet; proposal: Proposal | null; validated: boolean; onleave: () => void } = $props();
  const group = $derived(sheet.groups.find((g) => g.key === piece.groupKey) ?? null);
  const groupPieces = $derived(sheet.pieces.filter((p) => p.groupKey === piece.groupKey).length);
  const ids = $derived(new Set(piece.elementIds));
  let picked = $state<number | null>(null);
  const member = $derived(piece.members.find((m) => m.elementId === picked) ?? piece.governing ?? piece.members[0]);
  const reasonText = (m: EngineMessage) => (m.key.startsWith('steelSheet.unevaluated::') ? tp('steelSheet.unevaluated', { what: m.key.slice('steelSheet.unevaluated::'.length) }) : te(m));
  /** Something frames into the piece between its ends: where a deduced flange is taken as held. */
  const framedBetween = $derived.by(() => {
    const count = new Map<number, number>();
    for (const id of piece.elementIds) { const e = modelStore.elements.get(id); if (e) for (const n of [e.nodeI, e.nodeJ]) count.set(n, (count.get(n) ?? 0) + 1); }
    const inner = new Set([...count].filter(([n, k]) => k === 2 && n !== piece.startNode && n !== piece.endNode).map(([n]) => n));
    if (inner.size === 0) return false;
    for (const e of modelStore.elements.values()) if (!ids.has(e.id) && (inner.has(e.nodeI) || inner.has(e.nodeJ))) return true;
    return false;
  });
  function showInModel() { uiStore.selectElements(piece.elementIds); onleave(); }
</script>

<div class="spd" data-testid="steel-piece-detail">
  <header class="spd-h">
    <strong>{pieceName(piece, t)} · {piece.sectionName} · {piece.gradeName}</strong>
    <span class="dim">{tp('steelSheet.piece.weight', { kgm: num(piece.kgPerM, 1), kg: num(piece.kgPerM * piece.cutLength, 1) })}</span>
    {#if piece.paintPerM !== null}<span class="dim">{tp('steelSheet.piece.paint', { m2: num(piece.paintPerM * piece.cutLength, 2) })}</span>{/if}
    <button type="button" class="spd-btn" onclick={showInModel} data-testid="steel-piece-show">{t('steelSheet.selectInModel')}</button>
  </header>

  <div class="spd-grid">
    <section class="spd-col">
      <SteelPieceFigure {piece} />
      <h4>{t('steelSheet.bracing.title')}</h4>
      {#if piece.role === 'beam' && piece.flanges.bottom.source === 'deduced' && framedBetween}<p class="note warn" data-testid="steel-piece-bottom-note">{t('steelSheet.bracing.bottomNote')}</p>{/if}
      <SteelBracingEditor ids={piece.elementIds} lb={piece.flanges} />
      <h4>{t('steelSheet.tab.profile')}</h4>
      {#if group && groupPieces > 1}<p class="note">{tp('steelSheet.piece.groupNote', { n: groupPieces, name: group.name ?? t(`steelSheet.role.${group.role}`) })}</p>{/if}
      {#if proposal?.kind === 'change'}
        <p class="prop" data-testid="steel-piece-proposal-detail">{tp('steelSheet.piece.proposal', { profile: proposal.profile.name, ratio: proposal.ratio === null ? '—' : num(proposal.ratio, 2), kg: `${proposal.deltaKg >= 0 ? '+' : ''}${num(proposal.deltaKg, 0)}` })}
          <button type="button" class="spd-btn primary" onclick={() => steelSheets.adopt([piece.groupKey])} disabled={steelSheets.busy || steelSheets.outOfDate} data-testid="steel-piece-adopt">{t('steelSheet.piece.adoptOne')}</button></p>
      {/if}
      {#if group?.profile && !steelSheets.outOfDate}
        <SteelProfilePicker {group} {validated} />
      {:else if steelSheets.outOfDate}
        <p class="note">{t('steelSheet.picker.outOfDate')}</p>
      {:else}
        <p class="note">{t('steelSheet.picker.notCatalogue')}</p>
      {/if}
      <details class="spd-more">
        <summary>{t('steelSheet.tab.assumptions')}</summary>
        <p class="note">{t('steelSheet.assumptionsNote')}</p>
        <ProSteelLbEditor steelIds={ids} bare bracing={false} />
        <TensionConnectionEditor ids={piece.elementIds} />
        <AngleCompressionEditor ids={piece.elementIds} />
      </details>
    </section>
    <section class="spd-col">
      <h4>{t('steelSheet.tab.checks')}</h4>
      {#if piece.members.length > 1}
        <div class="spd-members" role="tablist">
          {#each piece.members as m (m.elementId)}
            <button type="button" role="tab" aria-selected={member?.elementId === m.elementId} class:on={member?.elementId === m.elementId} class={m.verdict} onclick={() => (picked = m.elementId)} data-testid="steel-piece-member-{m.elementId}">#{m.elementId} · {m.ratio === null ? '—' : num(m.ratio, 2)}</button>
          {/each}
        </div>
      {/if}
      {#if member}
        {#if member.proven}<p class="proven" title={t('steel.results.provenHint')} data-testid="steel-piece-proven-{member.elementId}">{t('steel.results.proven')} [{num(member.proven.lower, 3)}, {num(member.proven.upper, 3)}]</p>{/if}
        {#if member.reasons.length}<ul class="reasons">{#each member.reasons as m, i (i)}<li>{reasonText(m)}</li>{/each}</ul>{/if}
        <SteelMemberSheet rows={member.rows} elementId={member.elementId} />
      {/if}
    </section>
  </div>
</div>

<style>
  .spd { padding: 10px 12px; display: flex; flex-direction: column; gap: 10px; }
  .spd-h { display: flex; align-items: baseline; flex-wrap: wrap; gap: 6px 14px; font-size: 0.8rem; }
  .spd-grid { display: grid; grid-template-columns: minmax(280px, 420px) 1fr; gap: 16px; }
  .spd-col { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  h4 { margin: 4px 0 0; font-size: 0.7rem; letter-spacing: 0.05em; text-transform: uppercase; color: var(--st-text-3); font-weight: 600; }
  .dim { color: var(--st-text-3); font-size: 0.72rem; }
  .note { margin: 0; font-size: 0.72rem; color: var(--st-text-3); }
  .note.warn { color: var(--st-amber-text); }
  .prop { margin: 0; display: flex; align-items: center; flex-wrap: wrap; gap: 8px; font-size: 0.74rem; }
  .spd-btn { font: inherit; font-size: 0.72rem; border: 1px solid var(--st-hair-strong); background: var(--st-surface); color: var(--st-text); border-radius: 4px; padding: 3px 9px; cursor: pointer; }
  .spd-btn.primary { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .spd-btn:disabled { opacity: 0.5; cursor: default; }
  .spd-btn:focus-visible, .spd-members button:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .spd-more summary { cursor: pointer; font-size: 0.74rem; color: var(--st-text-2); }
  .spd-members { display: flex; flex-wrap: wrap; gap: 4px; }
  .spd-members button { font: inherit; font-size: 0.7rem; padding: 2px 8px; border: 1px solid var(--st-hair-strong); border-radius: 10px; background: var(--st-surface); color: var(--st-text-2); cursor: pointer; }
  .spd-members button.on { border-color: var(--st-interactive); color: var(--st-text); }
  .spd-members button.fail { color: var(--st-red-text); }
  .proven { margin: 0; font-size: 0.72rem; color: var(--st-text-2); }
  .reasons { margin: 0; padding-left: 16px; font-size: 0.72rem; color: var(--st-amber-text); }
  @media (max-width: 900px) { .spd-grid { grid-template-columns: 1fr; } }
</style>
