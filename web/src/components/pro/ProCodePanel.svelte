<script lang="ts">
  import { ask } from '../../lib/store/ask.svelte';
  /**
   * The model as code: read it, edit it, apply it, share it.
   *
   * Code and model meet only when the user says so: Apply writes the code into the model as one
   * undo step (`model/code/apply.ts`), Update rewrites the code from the model. The bar at the top
   * says which of the two is ahead. A text with any error is not applied at all, and every error is
   * listed with its line. JSON from a `.ded` — the whole file or a few of its blocks — is turned into
   * code first (`model/code/json-import.ts`), so what it would change can be read before applying.
   */
  import { modelStore } from '../../lib/store';
  import { t, tp } from '../../lib/i18n';
  import { accountGate } from '../../lib/store/account-gate.svelte';
  import { saveFile } from '../../lib/export/save-file';
  import { codeToModel, modelToCode, type CodeError } from '../../lib/model/code/format';
  import { applyCode } from '../../lib/model/code/apply';
  import { importJson, looksLikeJson } from '../../lib/model/code/json-import';
  import { DERIVED_FIELDS } from '../../lib/model/code/coverage';
  import { axesStore } from '../../lib/axes/axes.svelte';
  import { untrack } from 'svelte';
  import { codeFocus } from '../../lib/store/loads-panel-view.svelte';

  const mod = typeof navigator !== 'undefined' && navigator.platform?.includes('Mac') ? '⌘' : 'Ctrl';
  const axes = () => (axesStore.frame.identity ? undefined : axesStore.choice);

  let text = $state(modelToCode(modelStore.snapshot(), axes()));
  let generatedFrom = $state(modelStore.modelVersion);
  let lastGenerated = $state(text);
  let errors = $state<CodeError[]>([]);
  let message = $state<string | null>(null);
  let area: HTMLTextAreaElement | undefined = $state();
  let fileInput: HTMLInputElement | undefined = $state();

  const dirty = $derived(text !== lastGenerated);
  /** The model moved on since the text was written from it. */
  const behind = $derived(modelStore.modelVersion !== generatedFrom);
  const isJson = $derived(looksLikeJson(text));
  const sync = $derived(isJson ? 'json' : dirty && behind ? 'both' : dirty ? 'edited' : behind ? 'behind' : 'synced');
  const lineCount = $derived.by(() => { let n = 1, i = -1; while ((i = text.indexOf('\n', i + 1)) !== -1) n++; return n; });

  $effect(() => { void axesStore.choice; untrack(() => { if (!dirty) write(); }); });

  $effect(() => {
    if (!area || !codeFocus.loads) return;
    codeFocus.loads = false;
    const at = text.search(/^load /m);
    if (at < 0) return;
    area.focus();
    area.setSelectionRange(at, at);
    const lineHeight = parseFloat(getComputedStyle(area).lineHeight) || 16;
    area.scrollTop = Math.max(0, text.slice(0, at).split('\n').length - 2) * lineHeight;
  });

  function write() {
    text = modelToCode(modelStore.snapshot(), axes());
    lastGenerated = text;
    generatedFrom = modelStore.modelVersion;
    errors = [];
    message = null;
  }

  async function update() {
    if (dirty && !(await ask(t('code.confirmDiscard'), { yes: t('app.discard'), danger: true }))) return;
    write();
    message = t('code.updated');
  }

  /** The code keyword each model field is written with, to name what a JSON block replaces. */
  const KEYWORD: Record<string, string> = {
    nodes: 'node', elements: 'member', materials: 'material', sections: 'section', supports: 'support', plates: 'plate', quads: 'quad',
    loadCases: 'case', combinations: 'combination', loads: 'load', groups: 'group', constraints: 'constraint', connectors: 'connector', footings: 'footing',
  };

  function convertJson() {
    message = null;
    const r = importJson(text, modelStore.snapshot());
    if (!r.ok) {
      errors = [{ line: r.reason === 'invalid' ? r.line : 1, message: r.reason === 'invalid' ? tp('code.jsonInvalid', { error: r.detail }) : t('code.jsonEmpty') }];
      return;
    }
    try {
      lastGenerated = modelToCode(modelStore.snapshot(), axes());
      text = modelToCode(r.snapshot, axes());
      generatedFrom = modelStore.modelVersion;
    } catch (e) {
      errors = [{ line: 1, message: tp('code.jsonInvalid', { error: (e as Error).message }) }];
      return;
    }
    errors = codeToModel(text).errors;
    message = r.whole ? t('code.jsonWhole') : tp('code.jsonPart', { fields: r.fields.map((f) => KEYWORD[f] ?? f).join(', ') });
  }

  async function apply() {
    if (isJson) { convertJson(); return; }
    if (!dirty) return;
    if (behind && !(await ask(t('code.confirmOverwrite')))) return;
    message = null;
    const r = applyCode(text);
    if (!r.applied) { errors = r.errors; return; }
    errors = [];
    lastGenerated = text;
    generatedFrom = modelStore.modelVersion;
    message = r.keptReinforcement > 0 ? tp('code.appliedKept', { n: r.keptReinforcement }) : t('code.applied');
  }

  function onKey(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); apply(); }
  }

  /** Put the caret on a line, so an error can be fixed where it is. */
  function goTo(line: number) {
    if (!area) return;
    const lines = text.split('\n');
    const start = lines.slice(0, Math.max(0, line - 1)).reduce((s, l) => s + l.length + 1, 0);
    area.focus();
    area.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0));
    const lh = area.scrollHeight / Math.max(1, lines.length);
    area.scrollTop = Math.max(0, (line - 4) * lh);
  }

  async function copy() {
    await navigator.clipboard.writeText(text);
    message = t('code.copied');
  }

  function download() {
    saveFile(`${(modelStore.model.name || 'model').replace(/[^\w.-]+/g, '_')}.stabileo.txt`, () => new Blob([text], { type: 'text/plain;charset=utf-8' }));
  }

  async function openFile(e: Event) {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    if (dirty && !(await ask(t('code.confirmDiscard'), { yes: t('app.discard'), danger: true }))) return;
    text = await f.text();
    errors = [];
    if (looksLikeJson(text)) { convertJson(); return; }
    message = tp('code.loaded', { name: f.name });
  }
</script>

<div class="cp" data-testid="code-panel">
  <div class="cp-sync" data-state={sync} role="status" data-testid="cp-sync">
    <span class="cp-sync-dot" aria-hidden="true"></span>
    <span class="cp-sync-text">
      {#if sync === 'json'}{t('code.jsonDetected')}
      {:else if sync === 'both'}{t('code.both')}
      {:else if sync === 'edited'}{t('code.unapplied')}
      {:else if sync === 'behind'}{t('code.behind')}
      {:else}{t('code.synced')}{/if}
    </span>
  </div>

  <div class="cp-bar">
    {#if isJson}
      <button class="cp-primary" onclick={convertJson} data-testid="cp-convert">{t('code.convertJson')}</button>
    {:else}
      <button class="cp-primary" class:lit={dirty} onclick={apply} disabled={!dirty} title="{t('code.apply')} ({mod}+Enter)" data-testid="cp-apply">{t('code.apply')}</button>
    {/if}
    <button class:lit={behind && !dirty} onclick={update} title={t('code.fromModel')} data-testid="cp-regenerate">↻ {t('code.fromModel')}</button>
    <span class="cp-gap"></span>
    <button onclick={() => accountGate.guard('code', copy)}>{t('code.copy')}</button>
    <button onclick={download}>{t('code.download')}</button>
    <button onclick={() => fileInput?.click()}>{t('code.open')}</button>
    <input type="file" accept=".txt,.stabileo,.ded,.json" bind:this={fileInput} onchange={openFile} hidden />
  </div>
  <p class="cp-status">{tp('code.size', { lines: lineCount, chars: text.length })}</p>
  <textarea bind:this={area} bind:value={text} onkeydown={onKey} spellcheck="false" wrap="off" data-testid="cp-text"></textarea>

  {#if errors.length > 0}
    <div class="cp-errors" role="alert" data-testid="cp-errors">
      <p>{tp('code.errors', { n: errors.length })}</p>
      <ul>
        {#each errors.slice(0, 50) as e, i (i)}
          <li><button class="cp-line" onclick={() => goTo(e.line)}>{tp('code.line', { n: e.line })}</button> {e.message}</li>
        {/each}
      </ul>
    </div>
  {/if}
  {#if message}<p class="cp-done" data-testid="cp-done">{message}</p>{/if}

  <details class="cp-covers">
    <summary>{t('code.notCarried')}</summary>
    <ul>{#each Object.keys(DERIVED_FIELDS) as f (f)}<li><code>{f}</code> — {t(`code.derived.${f}`)}</li>{/each}</ul>
    <p>{t('code.dedNote')}</p>
  </details>
</div>

<style>
  .cp { display: flex; flex-direction: column; gap: 6px; font-size: 0.72rem; height: 100%; padding: 0.75rem 0 0.9rem; box-sizing: border-box; }
  .cp-sync {
    display: flex; align-items: center; gap: 8px; padding: 6px 8px;
    border: 1px solid var(--st-hair-strong); border-left: 3px solid var(--st-ok); border-radius: 4px;
    background: var(--st-surface-2); color: var(--st-text-2); font-size: 0.7rem;
  }
  .cp-sync-dot { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--st-ok); }
  .cp-sync[data-state='behind'], .cp-sync[data-state='edited'], .cp-sync[data-state='json'] { border-left-color: var(--st-warn); }
  .cp-sync[data-state='behind'] .cp-sync-dot, .cp-sync[data-state='edited'] .cp-sync-dot, .cp-sync[data-state='json'] .cp-sync-dot { background: var(--st-warn); }
  .cp-sync[data-state='both'] { border-left-color: var(--st-danger); }
  .cp-sync[data-state='both'] .cp-sync-dot { background: var(--st-danger); }
  .cp-bar { display: flex; gap: 4px; flex-wrap: wrap; align-items: center; }
  .cp-gap { flex: 1; }
  button {
    padding: 3px 8px; font-size: 0.66rem; color: var(--st-text); background: var(--st-surface-3);
    border: 1px solid var(--st-hair-strong); border-radius: 3px; cursor: pointer;
  }
  button:disabled { opacity: 0.35; cursor: not-allowed; }
  .cp-primary { border-color: var(--st-accent); }
  button.lit { background: var(--st-accent-fill); border-color: var(--st-accent); color: var(--st-text-on-accent); }
  .cp-status { margin: 0; color: var(--st-text-3); font-size: 0.64rem; }
  textarea {
    flex: 1; min-height: 320px; width: 100%; box-sizing: border-box; resize: vertical;
    font-family: ui-monospace, monospace; font-size: 0.66rem; line-height: 1.45; tab-size: 2;
    background: var(--st-surface-2); color: var(--st-text-2); border: 1px solid var(--st-surface-3); border-radius: 3px; padding: 6px;
  }
  .cp-errors { color: var(--st-danger); font-size: 0.66rem; }
  .cp-errors p { margin: 0 0 2px; }
  .cp-errors ul { margin: 0; padding-left: 1rem; }
  .cp-line { padding: 0 4px; font-size: 0.62rem; color: var(--st-interactive); background: transparent; border: none; text-decoration: underline; }
  .cp-done { margin: 0; color: var(--st-ok); }
  .cp-covers { color: var(--st-text-3); font-size: 0.64rem; }
  .cp-covers ul { margin: 4px 0; padding-left: 1rem; }
  .cp-covers p { margin: 0; font-style: italic; }
</style>
