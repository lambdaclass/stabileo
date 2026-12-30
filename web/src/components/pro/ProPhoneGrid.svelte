<script lang="ts">
  /**
   * The phone panel's command grid, by group.
   *
   * The other half of the shell extracted from `ProPanel.svelte`. It renders INSIDE
   * `.pro-content` so it scrolls away with the numbers — the grid used to sit up with the head,
   * which held 256 px of the panel permanently on the stage where the content matters most.
   *
   * Presentational only, and it shares `PhoneShell` with `ProPhoneNav`: the pills up there
   * decide what this shows, which is why the state is in neither component.
   */
  import { forceSymbol } from '../../lib/i18n/force-symbols';
  import { t } from '../../lib/i18n';
  import { resultsStore, uiStore } from '../../lib/store';
  import Icon from '../ribbon/Icon.svelte';
  import type { PhoneShell } from '../../lib/pro/phone-shell.svelte';
  import { proPhoneStage } from '../../lib/pro/phone-stage.svelte';

  const { shell }: { shell: PhoneShell } = $props();
  /** Model leads to Analyse, where Solve and its settings are, and Analyse back to Model: the step a phone takes most. */
  const next = $derived(shell.stage?.id === 'model' ? 'analyse' : shell.stage?.id === 'analyse' ? 'model' : null);
  const nextLabel = $derived(next ? t(shell.stages.find((s) => s.id === next)?.labelKey ?? '') : '');
</script>

    {#if uiStore.isMobile}
        {#if shell.gridOpen}
        <div class="pm-groups" data-stage={shell.stage?.id} data-testid="pm-grid">
        {#each shell.groups as g (g.id)}
            <section class="pm-group">
                <h4 class="pm-group-title">{t(g.labelKey)}</h4>
                <div class="pm-grid">
                  {#each g.cmds as c (c.id)}
                    {@const on = !c.enabled || c.enabled()}
                    <button
                        class="pm-cell"
                        class:active={!!c.diagram && shell.isActive(c)}
                        disabled={!on}
                        data-testid="pm-cmd-{c.id}"
                        onclick={() => shell.run(c)}
                        title={c.label ? `${t(c.labelKey)} (${forceSymbol(c.label)})` : t(c.labelKey)}
                    >
                        <!--
                          The icon is always drawn, and the SHORT name goes under it.
                          Before, a diagram cell showed its symbol where the icon goes
                          and the full name underneath — "Momento flector respecto a
                          y" ellipsised to "Momento flector respect…" in a 116 px
                          cell, which is a truncation pretending to be a label. The
                          symbol IS the short name for those; the full one is in the
                          tooltip, exactly as the desktop ribbon does it.
                        -->
                        <span class="pm-cell-icon">
                          <Icon name={c.icon ?? 'data'} size={20} rotate={c.rotate ?? 0} />
                        </span>
                        <span class="pm-cell-label" class:symbol={!!c.label}>{c.label ? forceSymbol(c.label) : t(c.shortKey ?? c.labelKey)}</span>
                    </button>
                  {/each}
                  {#if g.id === 'diagrams'}
                    <button
                      class="pm-cell"
                      class:active={uiStore.mobileResultsPanelOpen}
                      disabled={!resultsStore.results && !resultsStore.results3D}
                      aria-pressed={uiStore.mobileResultsPanelOpen}
                      data-testid="pmt-results"
                      onclick={() => (uiStore.mobileResultsPanelOpen = !uiStore.mobileResultsPanelOpen)}
                      title={t('mobile.results')}
                    >
                      <span class="pm-cell-icon"><Icon name="deformed" size={20} /></span>
                      <span class="pm-cell-label">{t('mobile.results')}</span>
                    </button>
                  {/if}
                </div>
            </section>
          {/each}
          {#if next}
            <button class="pm-next" class:forward={next === 'analyse'} onclick={() => proPhoneStage.show(next)} data-testid="pm-next-stage" data-next={next}>
              {#if next === 'model'}<span aria-hidden="true">←</span>{/if}
              <span>{nextLabel}</span>
              {#if next === 'analyse'}<span aria-hidden="true">→</span>{/if}
            </button>
          {/if}
        </div>
        {/if}
    {/if}

<style>
  .pm-next {
    position: sticky;
    bottom: 8px;
    align-self: flex-end;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 44px;
    padding: 0 16px;
    border: 1px solid var(--st-hair-strong);
    border-radius: 22px;
    background: var(--st-surface-3);
    color: var(--st-text);
    font: inherit;
    font-size: 0.82rem;
    font-weight: 600;
    box-shadow: 0 6px 16px -8px rgba(0, 0, 0, 0.6);
    cursor: pointer;
  }
  .pm-next.forward { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .pm-groups {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 8px;
  }


  .pm-group-title {
    margin: 0 0 3px;
    font-family: var(--st-mono);
    font-size: 0.62rem;
    font-weight: 400;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--st-text-3);
  }

  /*
     The count per row follows the screen instead of being three.
     ───────────────────────────────────────────────────────────
     `auto-fill` with a 76 px floor: four across at 375, five at 430, more on a
     tablet — and the cells stay near-square rather than stretching into
     letterboxes as the screen grows, which is what a fixed three columns did.
  */
  .pm-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(76px, 1fr));
    gap: 4px;
  }

  .pm-cell {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    /* Near-square: the icon needs the height as much as the word needs width. */
    min-height: 62px;
    padding: 4px 2px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
    color: var(--st-text-2);
    cursor: pointer;
    overflow: hidden;
  }

  .pm-cell-icon { display: flex; color: var(--st-text); line-height: 1; }

  /* N, My, Vz are notation, so the label takes the mono face when it is one. */
  .pm-cell-label.symbol {
    font-family: var(--st-mono);
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.02em;
  }

  .pm-cell-label {
    font-size: 0.62rem;
    line-height: 1.15;
    text-align: center;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .pm-cell.active {
    background: var(--st-selected-bg);
    border-color: var(--st-accent);
    color: var(--st-text);
  }
  .pm-cell.active .pm-cell-icon { color: var(--st-accent); }

  /* Greyed, never removed — the same rule the ribbon follows. */
  .pm-cell:disabled { opacity: 0.34; cursor: default; }


</style>
