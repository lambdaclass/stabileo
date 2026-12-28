<script lang="ts">
  /**
   * One piece opened in place: its main figures first (lengths, weight, the ratio that governs); the
   * profile, which is its design group's and so changes for every piece of the group; how it is
   * braced; and the checks of each of its members with the working, line by line.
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
  import ColdFormedEditor from './ColdFormedEditor.svelte';
  import ColdFormedSizing from './ColdFormedSizing.svelte';
  import SteelProfilePicker from './SteelProfilePicker.svelte';
  import SteelBracingEditor from '../steel/SteelBracingEditor.svelte';
  import Tip from './Tip.svelte';
  import { noProposalReason } from '../../../lib/steel-sheets/no-proposal';

  let { piece, sheet, proposal, validated, onleave }: { piece: SheetPiece; sheet: SteelSheet; proposal: Proposal | null; validated: boolean; onleave: () => void } = $props();
  const group = $derived(sheet.groups.find((g) => g.key === piece.groupKey) ?? null);
  const groupPieces = $derived(sheet.pieces.filter((p) => p.groupKey === piece.groupKey).length);
  const ids = $derived(new Set(piece.elementIds));
  let picked = $state<number | null>(null);
  const member = $derived(piece.members.find((m) => m.elementId === picked) ?? piece.governing ?? piece.members[0]);
  const governs = $derived(piece.governing?.governing);
  const reasonText = (m: EngineMessage) => (m.key.startsWith('steelSheet.unevaluated::') ? tp('steelSheet.unevaluated', { what: m.key.slice('steelSheet.unevaluated::'.length) }) : te(m));
  const tone = (r: number | null) => (r === null ? 'none' : r > 1 ? 'fail' : r > 0.95 ? 'warn' : validated ? 'ok' : 'prov');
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
    <strong class="spd-name">{pieceName(piece, t)}</strong>
    <span class="spd-prof" data-testid="steel-piece-section">{piece.sectionName} · {piece.gradeName}</span>
    <dl class="spd-facts">
      <div><dt>{t('steelSheet.piece.length')}</dt><dd data-testid="steel-piece-length">{num(piece.length, 3)} m</dd></div>
      <div><dt>{t('steelSheet.piece.cut')}</dt><dd data-testid="steel-piece-cut">{num(piece.cutLength, 3)} m</dd></div>
      <div><dt>kg/m</dt><dd>{num(piece.kgPerM, 1)}</dd></div>
      <div><dt>kg</dt><dd data-testid="steel-piece-kg">{num(piece.kgPerM * piece.cutLength, 1)}</dd></div>
      {#if piece.paintPerM !== null}<div><dt>m²</dt><dd>{num(piece.paintPerM * piece.cutLength, 2)}</dd></div>{/if}
      <div class="ratio {tone(piece.ratio)}"><dt>η</dt><dd data-testid="steel-piece-detail-ratio">{piece.ratio === null ? '—' : num(piece.ratio, 2)}</dd></div>
      {#if governs}<div><dt>{t('steelSheet.col.governs')}</dt><dd>{governs.clause}{#if governs.combination}<span class="dim"> · {governs.combination}</span>{/if}</dd></div>{/if}
    </dl>
    <button type="button" class="spd-btn" onclick={showInModel} data-testid="steel-piece-show">{t('steelSheet.selectInModel')}</button>
  </header>

  <div class="spd-grid">
    <section class="spd-col">
      <h4>{t('steelSheet.tab.profile')}{#if group && groupPieces > 1}<Tip text={tp('steelSheet.piece.groupNote', { n: groupPieces, name: group.name ?? t(`steelSheet.role.${group.role}`) })} />{/if}</h4>
      {#if proposal?.kind === 'change'}
        <p class="prop" data-testid="steel-piece-proposal-detail">{tp('steelSheet.piece.proposal', { profile: proposal.profile.name, ratio: proposal.ratio == null ? '—' : num(proposal.ratio, 2), kg: `${proposal.deltaKg >= 0 ? '+' : ''}${num(proposal.deltaKg, 0)}` })}
          <button type="button" class="spd-btn primary" onclick={() => steelSheets.adopt([piece.groupKey])} disabled={steelSheets.busy || steelSheets.outOfDate} data-testid="steel-piece-adopt">{t('steelSheet.piece.adoptOne')}</button></p>
      {/if}
      {#if proposal?.kind === 'none'}<p class="note warn" data-testid="steel-piece-none-why">{noProposalReason(group, tp)}</p>{/if}
      {#if group?.profile && !steelSheets.outOfDate}
        <SteelProfilePicker {group} {validated} />
      {:else if steelSheets.outOfDate}
        <p class="note">{t('steelSheet.picker.outOfDate')}</p>
      {:else}
        <p class="note">{t('steelSheet.picker.notCatalogue')}</p>
      {/if}
      <h4>{t('steelSheet.bracing.title')}<Tip text={t('steelSheet.bracing.hint')} />{#if piece.role === 'beam' && piece.flanges.bottom.source === 'deduced' && framedBetween}<Tip warn text={t('steelSheet.bracing.bottomNote')} testid="steel-piece-bottom-note" />{/if}</h4>
      <SteelBracingEditor ids={piece.elementIds} lb={piece.flanges} />
      <ColdFormedEditor ids={piece.elementIds} />
      <details class="spd-more">
        <summary>{t('steelSheet.tab.assumptions')} <Tip text={t('steelSheet.assumptionsNote')} /></summary>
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
        {#if member.proven}<p class="proven" data-testid="steel-piece-proven-{member.elementId}">{t('steel.results.proven')} [{num(member.proven.lower, 3)}, {num(member.proven.upper, 3)}] <Tip text={t('steel.results.provenHint')} /></p>{/if}
        {#if member.reasons.length}<ul class="reasons">{#each member.reasons as m, i (i)}<li>{reasonText(m)}</li>{/each}</ul>{/if}
        <SteelMemberSheet rows={member.rows} elementId={member.elementId} />
      {/if}
    </section>
  </div>
  {#if group?.profile && !steelSheets.outOfDate}<ColdFormedSizing groupKey={group.key} ids={group.elementIds} />{/if}
</div>

<style>
  .spd { padding: 10px 12px; display: flex; flex-direction: column; gap: 10px; max-width: 100%; box-sizing: border-box; }
  .spd-h { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 14px; }
  .spd-name { font-size: 0.95rem; }
  .spd-prof { font-size: 0.82rem; font-weight: 600; }
  .spd-facts { display: flex; flex-wrap: wrap; gap: 4px 6px; margin: 0; }
  .spd-facts div { display: flex; flex-direction: column; padding: 2px 8px; border: 1px solid var(--st-hair); border-radius: 4px; background: var(--st-surface); min-width: 52px; }
  .spd-facts dt { font-size: 0.74rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--st-text-3); }
  .spd-facts dd { margin: 0; font-size: 0.8rem; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .ratio.fail dd { color: var(--st-red-text); }
  .ratio.warn dd { color: var(--st-amber-text); }
  .ratio.ok dd { color: var(--st-ok); }
  .ratio.prov dd { color: var(--st-provisional-text); }
  .spd-grid { display: grid; grid-template-columns: minmax(260px, 380px) minmax(0, 1fr); gap: 16px; }
  .spd-col { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  h4 { margin: 4px 0 0; display: flex; align-items: center; gap: 6px; font-size: 0.74rem; letter-spacing: 0.05em; text-transform: uppercase; color: var(--st-text-3); font-weight: 600; }
  .dim { color: var(--st-text-3); font-weight: 400; }
  .note { margin: 0; font-size: 0.74rem; color: var(--st-text-3); }
  .note.warn { color: var(--st-amber-text); }
  .prop { margin: 0; display: flex; align-items: center; flex-wrap: wrap; gap: 8px; font-size: 0.74rem; }
  .spd-btn { font: inherit; font-size: 0.74rem; border: 1px solid var(--st-hair-strong); background: var(--st-surface); color: var(--st-text); border-radius: 4px; padding: 3px 9px; cursor: pointer; }
  .spd-btn.primary { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .spd-btn:disabled { opacity: 0.5; cursor: default; }
  .spd-btn:focus-visible, .spd-members button:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .spd-more summary { cursor: pointer; font-size: 0.74rem; color: var(--st-text-2); display: flex; align-items: center; gap: 6px; }
  .spd-members { display: flex; flex-wrap: wrap; gap: 4px; }
  .spd-members button { font: inherit; font-size: 0.74rem; padding: 2px 8px; border: 1px solid var(--st-hair-strong); border-radius: 10px; background: var(--st-surface); color: var(--st-text-2); cursor: pointer; }
  .spd-members button.on { border-color: var(--st-interactive); color: var(--st-text); }
  .spd-members button.fail { color: var(--st-red-text); }
  .proven { margin: 0; font-size: 0.74rem; color: var(--st-text-2); display: flex; align-items: center; gap: 6px; }
  .reasons { margin: 0; padding-left: 16px; font-size: 0.74rem; color: var(--st-amber-text); }
  @media (max-width: 900px) { .spd-grid { grid-template-columns: minmax(0, 1fr); } }
</style>
