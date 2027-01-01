<script lang="ts">
  import { t, tp } from '../../lib/i18n';
  import type { RequestCheck, Target } from '../../lib/ai/request-check/compare';
  import { rowLabel, sideSaid } from '../../lib/ai/request-check/said';

  let { check, onShow }: { check: RequestCheck; onShow?: (target: Exclude<Target, { kind: 'selfWeight' }>) => void } = $props();
</script>

<section class="request-check" class:differs={check.differs} data-testid="ai-request-check" data-state={check.differs ? 'differs' : 'same'} role={check.differs ? 'alert' : 'status'}>
  <p class="rc-title">{t(check.differs ? 'ai.req.differs' : 'ai.req.same')}</p>
  {#if check.differs && check.source}<p class="rc-source" data-testid="ai-request-source">{t(`ai.req.source.${check.source}`)}</p>{/if}
  <table>
    <thead>
      <tr><td></td><th scope="col">{t('ai.req.asked')}</th><th scope="col">{t('ai.req.draft')}</th></tr>
    </thead>
    <tbody>
      {#each check.rows as row}
        <tr class={row.state} data-testid="ai-request-row" data-row={row.key} data-state={row.state}>
          <th scope="row">{rowLabel(row)}</th>
          <td>
            {#if row.asked.length}{sideSaid(row.asked)}{#if row.from}<q class="rc-from">{row.from}</q>{/if}
            {:else}<span class="rc-unsaid">{t('ai.req.notWritten')}</span>{/if}
          </td>
          <td>
            <span class="rc-drafted">{sideSaid(row.drafted)}</span>
            {#if row.state === 'differs' && row.where}
              {#if row.where.kind === 'selfWeight'}<span class="rc-where">{tp('ai.req.weightWhere', { name: t('table.selfWeight') })}</span>
              {:else}{@const where = row.where}<button type="button" class="rc-show" data-testid="ai-request-show" onclick={() => onShow?.(where)}>{t('ai.req.show')}</button>{/if}
            {/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
  <details class="rc-scope" data-testid="ai-request-scope"><summary>{t('ai.req.scopeTitle')}</summary>{t('ai.req.scope')}</details>
</section>

<style>
  .request-check { margin-top: 6px; padding: 6px 8px; border: 1px solid var(--st-hair-strong); border-left: 3px solid var(--st-ok); border-radius: 6px; background: var(--st-surface-2); font-size: 0.72rem; color: var(--st-text-2); }
  .request-check.differs { border-left-color: var(--st-warn); }
  .rc-title { margin: 0 0 4px; font-weight: 600; color: var(--st-text); }
  .rc-source { margin: 0 0 4px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 2px 4px; text-align: left; vertical-align: top; font-weight: 400; }
  thead th { color: var(--st-text-3); font-size: 0.68rem; }
  tbody th { color: var(--st-text-3); white-space: nowrap; }
  tr.differs .rc-drafted { color: var(--st-text); font-weight: 600; text-decoration: underline; text-decoration-color: var(--st-warn); text-underline-offset: 2px; }
  .rc-from { display: block; color: var(--st-text-3); }
  .rc-unsaid { color: var(--st-text-3); font-style: italic; }
  .rc-where { display: block; color: var(--st-text-3); }
  .rc-show { display: block; margin-top: 2px; padding: 1px 6px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: transparent; color: var(--st-text-2); font-size: 0.68rem; cursor: pointer; }
  .rc-show:hover { color: var(--st-text); border-color: var(--st-text-3); }
  .rc-scope { margin-top: 4px; color: var(--st-text-3); }
  .rc-scope summary { cursor: pointer; }
</style>
