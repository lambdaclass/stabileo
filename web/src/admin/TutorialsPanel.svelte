<script lang="ts">
  import { t, tp } from '../lib/i18n';
  import type { TutorialRow } from '../lib/api/admin';
  import { DEMO_TITLE_KEYS } from '../lib/tour/demo-titles';

  let { rows }: { rows: TutorialRow[] } = $props();

  const name = (id: string) => (DEMO_TITLE_KEYS[id] ? t(DEMO_TITLE_KEYS[id]) : id);
  const rate = (done: number, started: number) => (started > 0 ? `${Math.min(100, Math.round((done / started) * 100))}%` : '—');
</script>

<div class="ins-panel" data-testid="metric-tutorials">
  <h2>{t('admin.tut.title')}</h2>
  <p class="ins-panel-help">{t('admin.tut.help')}</p>
  {#if rows.length === 0}
    <p class="ins-muted">{t('admin.tut.empty')}</p>
  {:else}
    <div class="ins-table-wrap">
      <table class="ins-table">
        <thead>
          <tr>
            <th></th>
            <th>{t('admin.tut.started')}</th>
            <th>{t('admin.tut.done')}</th>
            <th>{t('admin.tut.rate')}</th>
            <th>{t('admin.tut.leftAt')}</th>
          </tr>
        </thead>
        <tbody>
          {#each rows as row (row.tutorial)}
            <tr data-testid={`tutorial-row-${row.tutorial}`}>
              <td>{name(row.tutorial)}</td>
              <td class="ins-mono">{row.started}</td>
              <td class="ins-mono">{row.done}</td>
              <td class="ins-mono strong">{rate(row.done, row.started)}</td>
              <td>{row.left_at.length ? row.left_at.map((l) => tp('admin.tut.card', { card: l.card, n: l.count })).join(' · ') : '—'}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>
