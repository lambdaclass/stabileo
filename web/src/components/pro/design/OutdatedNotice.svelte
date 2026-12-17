<!--
  Says that an output describes the model as it was before the last change.

  `detailing`: the bars were generated from an earlier model (`detailingStore.modelStale`), so the
  drawings, the bending schedule, the 3-D cage and the IFC bars describe that model.
  `built`: what this panel built (sheets, a report) was made before the last change; the panel
  passes whether its own fingerprint still matches.
  `workbook`: the project workbook's design sheets, which carry the same stamp in the file.
-->
<script lang="ts">
  import { underAudit, UNDER_AUDIT_URL, type AuditFeature } from '../../../lib/provenance/under-audit';
  import { auditNotice } from '../../../lib/provenance/audit-notice.svelte';
  import { t } from '../../../lib/i18n';
  import { detailingStore } from '../../../lib/store/detailing.svelte';

  let { what, stale = undefined, testid = 'outdated-notice', audit }: { audit?: readonly (AuditFeature | null)[]; what?: 'detailing' | 'sheets' | 'memoria' | 'exchange' | 'workbook'; stale?: boolean; testid?: string } = $props();
  const shown = $derived(audit ? underAudit(audit) && !auditNotice.closed : what && (stale ?? detailingStore.modelStale));
</script>

{#if shown && audit}
  <div class="under-audit" data-testid="under-audit-notice">
    <details>
      <summary data-testid="under-audit-toggle"><span class="dot" aria-hidden="true"></span>{t('underAudit.title')}<span class="chev" aria-hidden="true"></span></summary>
      <p>{t('underAudit.text')}</p>
      <a href={UNDER_AUDIT_URL} target="_blank" rel="noopener noreferrer">{t('underAudit.details')}</a>
    </details>
    <button type="button" class="close" aria-label={t('underAudit.close')} title={t('underAudit.close')} onclick={() => auditNotice.close()} data-testid="under-audit-close">×</button>
  </div>
{:else if shown}
  <p class="outdated" role="status" data-testid={testid}>{t(`outdated.${what}`)}</p>
{/if}

<style>
  .outdated {
    margin: 0; padding: 0.3rem 0.45rem; font-size: 0.68rem; line-height: 1.35;
    color: var(--st-warn); background: var(--st-warn-bg); border: 1px solid var(--st-warn); border-radius: 4px;
  }
  .under-audit {
    flex: none; align-self: flex-start; display: inline-flex; align-items: flex-start; box-sizing: border-box; max-width: 100%;
    border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); background: var(--st-surface-2);
    color: var(--st-text-2); font-size: 0.75rem; line-height: 1.45; overflow-wrap: anywhere;
  }
  details { flex: 0 1 auto; min-width: 0; }
  summary { display: flex; align-items: center; gap: 6px; min-height: 26px; padding-left: 8px; cursor: pointer; list-style: none; white-space: nowrap; }
  summary::-webkit-details-marker { display: none; }
  summary:hover, .close:hover { color: var(--st-text); }
  .dot { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--st-warn); }
  .chev { width: 5px; height: 5px; margin: -3px 2px 0; border: solid currentColor; border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); }
  details[open] .chev { margin-top: 3px; transform: rotate(225deg); }
  details p { margin: 2px 0 0; padding: 0 4px 0 8px; max-width: 60ch; }
  details a { display: inline-flex; align-items: center; min-height: 44px; min-width: 44px; margin-left: 8px; color: var(--st-interactive); text-decoration: underline; }
  .close { flex: none; width: 26px; height: 26px; padding: 0; border: 1px solid transparent; background: none; color: var(--st-text-3); font-size: 1rem; line-height: 1; cursor: pointer; }
  @media (pointer: coarse) {
    summary { min-height: 44px; padding-left: 12px; }
    .close { width: 44px; height: 44px; }
  }
</style>
