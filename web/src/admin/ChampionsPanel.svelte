<script lang="ts" module>
  import type { AdminAccount } from '../lib/api/admin';

  const EDU_TLD_RE = /\.(edu(?:\.[a-z]{2})?|ac\.[a-z]{2})$/i;
  const EDU_HOST_RE = /(?:@|\.)(uni-[a-z]+\.[a-z]{2}|uba\.ar|puc\.[a-z]{2}|usp\.br|unam\.mx|polimi\.it|ethz\.ch|epfl\.ch|tudelft\.nl|mit\.edu|stanford\.edu)$/i;
  const EDU_INST_RE = /\b(?:universi|institut|polytechn|politecn|facultad|college|school|escuela|academia|eth\b|mit\b|tu\s)/i;

  export function isAcademicChampion(u: Pick<AdminAccount, 'email' | 'institution'>): boolean {
    if (EDU_TLD_RE.test(u.email) || EDU_HOST_RE.test(u.email)) return true;
    const inst = u.institution?.name ?? '';
    return EDU_INST_RE.test(inst);
  }

  export function championScore(u: AdminAccount): number {
    let score = (u.project_count ?? 0) * 3;
    if (u.milestones?.first_analysis) score += 2;
    if (u.milestones?.first_save) score += 3;
    if (u.milestones?.first_export) score += 4;
    if (isAcademicChampion(u)) score += 3;
    if (u.category === 'active') score += 3;
    return score;
  }

  export function rankChampions(accounts: readonly AdminAccount[], limit = 6): AdminAccount[] {
    return accounts
      .filter((u) => u.is_active && !u.is_admin && championScore(u) >= 4)
      .sort((a, b) => championScore(b) - championScore(a) || (b.project_count ?? 0) - (a.project_count ?? 0))
      .slice(0, limit);
  }
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { adminAuth } from './admin-auth.svelte';
  import { adminApi } from '../lib/api/admin';
  import { adminErrorText } from './error-text';
  import { countryName } from './format';
  import { fmtOps, opsCopy } from './admin-ops-copy';
  import { i18n } from '../lib/i18n';

  let {
    onSelectUser,
  }: {
    onSelectUser: (id: string) => void;
  } = $props();

  const copy = $derived(opsCopy(i18n.locale));

  let open = $state(true);
  let champions = $state<AdminAccount[]>([]);
  let loading = $state(false);
  let loadError = $state<unknown>(null);

  onMount(() => {
    loading = true;
    loadError = null;
    void adminAuth
      .call(() => adminApi.listUsers({ status: 'active', sort_by: 'last_active_at', sort_dir: 'desc', limit: 100 }))
      .then((res) => {
        champions = rankChampions(res.data, 6);
      })
      .catch((err) => {
        champions = [];
        loadError = err;
      })
      .finally(() => {
        loading = false;
      });
  });
</script>

<div class="ins-panel chp" data-testid="admin-champions">
  <div class="chp-head">
    <div>
      <h2>{copy.championsTitle}</h2>
      <p class="chp-sub">{copy.championsSub}</p>
    </div>
    <button type="button" class="ins-btn" onclick={() => (open = !open)} data-testid="admin-champions-toggle">
      {open ? copy.championsToggleHide : copy.championsToggleShow}
    </button>
  </div>

  {#if open}
    {#if loadError}
      <div class="ins-banner" role="alert" data-testid="admin-champions-error">{adminErrorText(loadError)}</div>
    {:else if loading && champions.length === 0}
      <p class="ins-muted">…</p>
    {:else if champions.length === 0}
      <p class="ins-muted">{copy.championsEmpty}</p>
    {:else}
      <div class="chp-grid">
        {#each champions as u (u.id)}
          {@const edu = isAcademicChampion(u)}
          <button
            type="button"
            class="chp-card"
            onclick={() => onSelectUser(u.id)}
            data-testid={`champion-${u.id}`}
          >
            <div class="chp-top">
              <strong class="chp-name">{u.name || u.email}</strong>
              {#if edu}<span class="ins-tag ok">{copy.championsEduTag}</span>{/if}
            </div>
            <span class="chp-email">{u.email}</span>
            <div class="chp-meta">
              {#if u.institution?.name}<span class="chp-inst">{u.institution.name}</span>{/if}
              {#if u.signup_place?.country || u.country}
                <span>{countryName((u.signup_place?.country ?? u.country)!)}</span>
              {/if}
            </div>
            <div class="chp-tags">
              {#if (u.project_count ?? 0) > 0}
                <span class="ins-tag accent">{fmtOps(copy.championsProjects, { n: u.project_count ?? 0 })}</span>
              {/if}
              {#if u.milestones?.first_analysis}<span class="ins-tag">{copy.milestoneSolve}</span>{/if}
              {#if u.milestones?.first_save}<span class="ins-tag">{copy.milestoneSave}</span>{/if}
              {#if u.milestones?.first_export}<span class="ins-tag ok">{copy.milestoneExport}</span>{/if}
            </div>
          </button>
        {/each}
      </div>
    {/if}
  {/if}
</div>

<style>
  .chp { display: flex; flex-direction: column; gap: 10px; }
  .chp-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }
  .chp-head h2 { margin: 0 0 3px; font-size: 0.9rem; font-weight: 600; color: var(--st-text); }
  .chp-sub { margin: 0; font-size: 0.76rem; color: var(--st-text-2); }
  .chp-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    gap: 8px;
  }
  .chp-card {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    padding: 10px 12px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
    text-align: left;
    cursor: pointer;
    min-width: 0;
  }
  .chp-card:hover { border-color: var(--st-accent); }
  .chp-top {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }
  .chp-name {
    font-size: 0.82rem;
    color: var(--st-text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .chp-email {
    font-family: var(--st-mono);
    font-size: 0.72rem;
    color: var(--st-text-2);
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .chp-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    font-size: 0.74rem;
    color: var(--st-text-2);
  }
  .chp-inst { font-weight: 500; color: var(--st-text); }
  .chp-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 2px; }
</style>
