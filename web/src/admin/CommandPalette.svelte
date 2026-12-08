<script lang="ts">
  import { tick } from 'svelte';
  import { adminAuth } from './admin-auth.svelte';
  import { adminRoute, PAGE_PATHS, type AdminPage } from './admin-route.svelte';
  import { adminTheme } from './admin-theme.svelte';
  import { NAV_GROUPS } from './nav';
  import { overviewCopy } from './overview-copy';
  import { adminApi, type AdminAccount } from '../lib/api/admin';
  import { i18n, t } from '../lib/i18n';

  let {
    open = $bindable(false),
  }: {
    open?: boolean;
  } = $props();

  const copy = $derived(overviewCopy(i18n.locale));

  interface PaletteItem {
    id: string;
    group: 'pages' | 'actions' | 'users' | 'institutions';
    label: string;
    meta?: string;
    run: () => void;
  }

  let query = $state('');
  let selectedIdx = $state(0);
  let inputEl = $state<HTMLInputElement | null>(null);
  let matchedUsers = $state<AdminAccount[]>([]);
  let institutions = $state<{ id: string; name: string }[]>([]);
  let institutionsLoaded = false;
  let searchSeq = 0;

  $effect(() => {
    if (!open) return;
    query = '';
    selectedIdx = 0;
    matchedUsers = [];
    void tick().then(() => inputEl?.focus());
    if (!institutionsLoaded) {
      institutionsLoaded = true;
      void adminAuth
        .call(() => adminApi.institutionOptions())
        .then((list) => {
          institutions = list;
        })
        .catch(() => {
          institutionsLoaded = false;
        });
    }
  });

  $effect(() => {
    if (!open) {
      searchSeq++;
      matchedUsers = [];
      return;
    }
    const q = query.trim();
    const seq = ++searchSeq;
    if (q.length < 2) {
      matchedUsers = [];
      return;
    }
    const handle = setTimeout(() => {
      void adminAuth
        .call(() => adminApi.listUsers({ search: q, limit: 6 }))
        .then((res) => {
          if (seq === searchSeq && open) matchedUsers = res.data;
        })
        .catch(() => {
          if (seq === searchSeq) matchedUsers = [];
        });
    }, 180);
    return () => clearTimeout(handle);
  });

  const allPages: AdminPage[] = NAV_GROUPS.flatMap((g) => g.pages);

  const items = $derived.by((): PaletteItem[] => {
    const q = query.trim().toLowerCase();
    const out: PaletteItem[] = [];

    for (const page of allPages) {
      const label = t(`admin.nav.${page}`);
      const path = PAGE_PATHS[page];
      if (!q || label.toLowerCase().includes(q) || page.includes(q) || path.includes(q)) {
        out.push({
          id: `page:${page}`,
          group: 'pages',
          label,
          meta: path,
          run: () => adminRoute.navigate(page),
        });
      }
    }

    const actions: PaletteItem[] = [
      {
        id: 'act:queue',
        group: 'actions',
        label: copy.cmdOpenQueue,
        meta: '/autoresearch',
        run: () => adminRoute.navigate('autoresearch'),
      },
      {
        id: 'act:feedback',
        group: 'actions',
        label: copy.cmdOpenFeedback,
        meta: '/feedback',
        run: () => adminRoute.navigate('feedback'),
      },
      {
        id: 'act:theme',
        group: 'actions',
        label: copy.cmdToggleTheme,
        meta: adminTheme.current === 'dark' ? 'light' : 'dark',
        run: () => adminTheme.toggle(),
      },
    ];
    for (const act of actions) {
      if (!q || act.label.toLowerCase().includes(q)) out.push(act);
    }

    for (const u of matchedUsers) {
      out.push({
        id: `user:${u.id}`,
        group: 'users',
        label: u.name ? `${u.name} (${u.email})` : u.email,
        meta: u.institution?.name ?? u.country ?? '',
        run: () => adminRoute.open(`${PAGE_PATHS.users}?q=${encodeURIComponent(u.email)}`),
      });
    }

    if (q.length >= 2) {
      const matchedInst = institutions
        .filter((i) => i.name.toLowerCase().includes(q))
        .slice(0, 5);
      for (const inst of matchedInst) {
        out.push({
          id: `inst:${inst.id}`,
          group: 'institutions',
          label: inst.name,
          meta: PAGE_PATHS.users,
          run: () => adminRoute.open(`${PAGE_PATHS.users}?inst=${encodeURIComponent(inst.id)}`),
        });
      }
    }

    return out;
  });

  $effect(() => {
    if (selectedIdx >= items.length) selectedIdx = Math.max(0, items.length - 1);
  });

  function choose(item: PaletteItem) {
    open = false;
    item.run();
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      open = false;
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (items.length > 0) selectedIdx = (selectedIdx + 1) % items.length;
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (items.length > 0) selectedIdx = (selectedIdx - 1 + items.length) % items.length;
    } else if (e.key === 'Enter' && items[selectedIdx]) {
      e.preventDefault();
      choose(items[selectedIdx]!);
    }
  }

  function groupLabel(g: PaletteItem['group']): string {
    if (g === 'pages') return copy.cmdPages;
    if (g === 'users') return copy.cmdUsers;
    if (g === 'institutions') return copy.cmdInstitutions;
    return copy.cmdActions;
  }
</script>

{#if open}
  <div class="cmd-backdrop" role="presentation" onclick={() => (open = false)}>
    <div
      class="cmd-dialog"
      role="dialog"
      aria-modal="true"
      aria-label={copy.searchHint}
      tabindex="-1"
      onclick={(e) => e.stopPropagation()}
      onkeydown={onKeydown}
      data-testid="admin-command-palette"
    >
      <div class="cmd-input-row">
        <svg class="cmd-icon" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
          <circle cx="9" cy="9" r="6" fill="none" stroke="currentColor" stroke-width="1.6" />
          <path d="M13.5 13.5L17.5 17.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        </svg>
        <input
          bind:this={inputEl}
          bind:value={query}
          class="cmd-input"
          type="search"
          placeholder={copy.cmdPlaceholder}
          aria-label={copy.cmdPlaceholder}
          data-testid="admin-command-input"
        />
        <kbd class="cmd-kbd">Esc</kbd>
      </div>

      <div class="cmd-list" role="listbox">
        {#if items.length === 0}
          <p class="cmd-empty">{copy.cmdEmpty}</p>
        {:else}
          {#each items as item, idx (item.id)}
            {#if idx === 0 || items[idx - 1]?.group !== item.group}
              <div class="cmd-group">{groupLabel(item.group)}</div>
            {/if}
            <button
              type="button"
              role="option"
              aria-selected={idx === selectedIdx}
              class="cmd-item"
              class:is-selected={idx === selectedIdx}
              onmouseenter={() => (selectedIdx = idx)}
              onclick={() => choose(item)}
              data-testid={`cmd-item-${item.id}`}
            >
              <span class="cmd-item-label">{item.label}</span>
              {#if item.meta}
                <span class="cmd-item-meta">{item.meta}</span>
              {/if}
            </button>
          {/each}
        {/if}
      </div>

      <div class="cmd-foot">{copy.cmdHint}</div>
    </div>
  </div>
{/if}

<style>
  .cmd-backdrop {
    position: fixed;
    inset: 0;
    z-index: 70;
    background: rgba(0, 0, 0, 0.55);
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding: min(12vh, 96px) 16px 24px;
  }
  .cmd-dialog {
    width: min(580px, 100%);
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius-lg);
    overflow: hidden;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.4);
    display: flex;
    flex-direction: column;
  }
  .cmd-input-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px 14px;
    border-bottom: 1px solid var(--st-hair);
  }
  .cmd-icon { color: var(--st-text-2); flex: none; }
  .cmd-input {
    flex: 1;
    min-width: 0;
    background: none;
    border: none;
    color: var(--st-text);
    font-size: 0.92rem;
    outline: none;
  }
  .cmd-kbd {
    padding: 2px 6px;
    border: 1px solid var(--st-hair-strong);
    border-radius: 4px;
    font-family: var(--st-mono);
    font-size: 0.72rem;
    color: var(--st-text-2);
  }
  .cmd-list {
    max-height: min(56vh, 420px);
    overflow-y: auto;
    padding: 6px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .cmd-group {
    padding: 8px 10px 4px;
    font-size: 0.7rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--st-text-2);
  }
  .cmd-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    padding: 8px 10px;
    border: none;
    border-radius: var(--st-radius);
    background: transparent;
    color: var(--st-text);
    text-align: left;
    font-size: 0.84rem;
    cursor: pointer;
  }
  .cmd-item.is-selected {
    background: var(--st-surface-2);
    outline: 1px solid var(--st-accent);
  }
  .cmd-item-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .cmd-item-meta {
    font-family: var(--st-mono);
    font-size: 0.74rem;
    color: var(--st-text-2);
    flex: none;
  }
  .cmd-empty {
    margin: 24px 0;
    text-align: center;
    font-size: 0.84rem;
    color: var(--st-text-2);
  }
  .cmd-foot {
    padding: 8px 14px;
    border-top: 1px solid var(--st-hair);
    font-size: 0.75rem;
    color: var(--st-text-2);
    background: var(--st-surface-2);
  }
</style>
