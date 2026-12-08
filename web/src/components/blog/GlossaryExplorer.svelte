<script lang="ts">
  import { onMount, type Component } from 'svelte';
  import type { Block } from '../../lib/blog';
  import { ensureLocale, i18n, publicI18n } from '../../lib/i18n/store.svelte';
  import { REGIONAL_GLOSSARIES, commonTerm, type GlossaryEntry, type GlossaryLanguage } from '../../lib/glossary/regional-terms';
  import { flagEmoji, regionName } from '../../lib/i18n/variants/registry';
  import { smartQuotes as q } from '../../lib/blog/typography';
  import { accounts } from '../../lib/features';
  import { accountGate } from '../../lib/store/account-gate.svelte';
  import { authStore } from '../../lib/store/auth.svelte';
  import { feedbackDialog } from '../../lib/store/feedback-dialog.svelte';

  let { block }: { block: Extract<Block, { k: 'glossary' }> } = $props();

  const LANGUAGES: { code: GlossaryLanguage; name: string }[] = [
    { code: 'es', name: 'Español' },
    { code: 'en', name: 'English' },
    { code: 'pt', name: 'Português' },
    { code: 'fr', name: 'Français' },
  ];

  const readerLanguage = (): GlossaryLanguage =>
    LANGUAGES.find((l) => l.code === publicI18n.locale)?.code ?? 'en';

  let chosen = $state<GlossaryLanguage | null>(null);
  const language = $derived(chosen ?? readerLanguage());
  const glossary = $derived(REGIONAL_GLOSSARIES[language]);
  const groups = $derived([
    { title: block.main, entries: glossary.entries.filter((e) => e.level === 'main') },
    { title: block.secondary, entries: glossary.entries.filter((e) => e.level === 'secondary') },
  ]);
  const numbers = $derived(new Intl.NumberFormat(publicI18n.locale));
  const accountsOn = __PUBLIC_FEATURES__.accounts && accounts();
  const canSuggest = $derived(accountsOn && (authStore.isAuthenticated || authStore.userLoginEnabled));
  let dialogs = $state.raw<Component[]>([]);

  onMount(() => {
    if (accountsOn && !feedbackDialog.hosted) void authStore.init();
  });

  async function suggest() {
    const topic = { language, regions: glossary.regions.map((r) => r.region) };
    if (!feedbackDialog.hosted) {
      const [, , gate, feedback] = await Promise.all([
        import('../../lib/i18n/full-dictionaries'),
        ensureLocale(i18n.locale),
        import('../account/AccountGateDialog.svelte'),
        import('../account/FeedbackDialog.svelte'),
      ]);
      dialogs = [gate.default, feedback.default];
    }
    accountGate.requireSignIn('feedback', () => feedbackDialog.suggestTerm(topic));
  }

  const differs = (entry: GlossaryEntry, first: string | undefined) => !!first && first !== commonTerm(entry);
</script>

<figure class="gx" data-testid="glossary-explorer" data-language={language}>
  <p class="gx-intro">{q(block.t)}</p>
  <div class="gx-langs" role="group">
    {#each LANGUAGES as l (l.code)}
      <button
        type="button"
        class="gx-lang"
        class:on={l.code === language}
        aria-pressed={l.code === language}
        lang={l.code}
        data-testid="glossary-lang-{l.code}"
        onclick={() => (chosen = l.code)}
      >{l.name}</button>
    {/each}
  </div>

  <div class="gx-scroll">
    <table class="gx-table" lang={language}>
      <thead>
        <tr>
          <th scope="col" class="gx-concept">{block.concept}</th>
          {#each glossary.regions as r (r.region)}
            <th scope="col"><span class="gx-flag" aria-hidden="true">{flagEmoji(r.region)}</span> {regionName(r.region, publicI18n.locale)}</th>
          {/each}
        </tr>
      </thead>
      {#each groups as group (group.title)}
        {#if group.entries.length}
          <tbody>
            <tr class="gx-group"><th scope="rowgroup" colspan={glossary.regions.length + 1}>{group.title}</th></tr>
            {#each group.entries as entry (entry.id)}
              <tr data-concept={entry.id}>
                <th scope="row" class="gx-concept" lang="en">{entry.gloss}</th>
                {#each glossary.regions as r (r.region)}
                  {@const terms = entry.terms[r.region] ?? []}
                  <td>
                    {#if terms.length}
                      <span class="gx-term" class:gx-diff={differs(entry, terms[0])}>{terms[0]}</span>
                      {#each terms.slice(1) as other}<span class="gx-alt">{other}</span>{/each}
                    {:else}
                      <span class="gx-none" aria-label="—">—</span>
                    {/if}
                  </td>
                {/each}
              </tr>
            {/each}
          </tbody>
        {/if}
      {/each}
    </table>
  </div>

  <details class="gx-sources">
    <summary>{block.sources}</summary>
    <ul>
      {#each glossary.regions as r (r.region)}
        <li>
          <strong>{flagEmoji(r.region)} {regionName(r.region, publicI18n.locale)}</strong>
          <span class="gx-words">{numbers.format(r.words)} {block.words}</span>
          <span class="gx-docs">
            {#each r.sources as s, i}{i ? ' · ' : ''}<span class="gx-doc">{s.title}</span> <small>({s.kind === 'code' ? block.codes : block.site})</small>{/each}
          </span>
        </li>
      {/each}
    </ul>
  </details>

  {#if canSuggest}
    <button type="button" class="gx-suggest" onclick={suggest} data-testid="glossary-suggest">{block.suggest}</button>
  {/if}
  {#each dialogs as Dialog, i (i)}<Dialog />{/each}
</figure>

<style>
  .gx { margin: 1.5rem 0; display: flex; flex-direction: column; gap: 0.75rem; }
  .gx-intro { margin: 0; }
  .gx-langs { display: flex; flex-wrap: wrap; gap: 0.35rem; }
  .gx-lang {
    padding: 0.3rem 0.75rem;
    border: 1px solid var(--st-hair-strong);
    border-radius: 999px;
    background: transparent;
    color: var(--st-text-2);
    font: inherit;
    font-size: 0.85rem;
    cursor: pointer;
  }
  .gx-lang:hover { color: var(--st-text); border-color: var(--st-accent); }
  .gx-lang.on { color: var(--st-accent); border-color: var(--st-accent); background: var(--st-surface-2); }
  .gx-scroll { overflow-x: auto; border: 1px solid var(--st-hair); border-radius: var(--st-radius); }
  .gx-table { border-collapse: collapse; width: 100%; font-size: 0.85rem; }
  .gx-table th, .gx-table td { padding: 0.4rem 0.55rem; border-bottom: 1px solid var(--st-hair); text-align: left; vertical-align: top; }
  .gx-table thead th { white-space: nowrap; font-weight: 600; color: var(--st-text); background: var(--st-surface-2); }
  .gx-concept { position: sticky; left: 0; background: var(--st-surface); color: var(--st-text-2); font-weight: 500; min-width: 9rem; }
  thead .gx-concept { background: var(--st-surface-2); }
  .gx-group th { background: var(--st-surface-2); color: var(--st-text-3); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.04em; position: sticky; left: 0; }
  .gx-term { display: block; color: var(--st-text-2); }
  .gx-term.gx-diff { color: var(--st-accent); font-weight: 600; }
  .gx-alt { display: block; color: var(--st-text-3); font-size: 0.78rem; }
  .gx-none { color: var(--st-text-3); }
  .gx-sources summary { cursor: pointer; color: var(--st-text-2); }
  .gx-sources ul { margin: 0.5rem 0 0; padding-left: 1.1rem; display: flex; flex-direction: column; gap: 0.35rem; font-size: 0.85rem; }
  .gx-words { color: var(--st-text-3); margin-left: 0.4rem; }
  .gx-docs { display: block; color: var(--st-text-2); }
  .gx-docs small { color: var(--st-text-3); }
  .gx-suggest {
    align-self: flex-start;
    padding: 0.45rem 0.9rem;
    border: 1px solid color-mix(in srgb, var(--st-accent) 55%, transparent);
    border-radius: var(--st-radius);
    background: color-mix(in srgb, var(--st-accent) 14%, var(--st-surface-2));
    color: var(--st-text);
    font: inherit;
    font-size: 0.9rem;
    font-weight: 600;
    cursor: pointer;
  }
  .gx-suggest:hover { background: color-mix(in srgb, var(--st-accent) 24%, var(--st-surface-2)); }
</style>
