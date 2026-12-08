<script lang="ts">
  import { t } from '../../lib/i18n';
  import { tabManager, uiStore } from '../../lib/store';
  import { saveProject, loadFile } from '../../lib/store/file';
  import { accountGate } from '../../lib/store/account-gate.svelte';
  import Icon from '../ribbon/Icon.svelte';
  import { examplesUi } from '../../lib/store/examples-ui.svelte';
  import { projectSettings } from '../../lib/store/project-settings.svelte';
  import { proPhoneStage } from '../../lib/pro/phone-stage.svelte';

  type Props = { pro: boolean; onProject: () => void; onDone: () => void; onNew?: () => void };
  let { pro, onProject, onDone, onNew }: Props = $props();

  const mod = typeof navigator !== 'undefined' && navigator.platform?.includes('Mac') ? '⌘' : 'Ctrl';

  /* Made on demand, not in the menu's markup: the menu closes (and unmounts) as the chooser opens. Safari opens a chooser only for an input in the document. */
  function chooseFile() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.ded,.json';
    input.hidden = true;
    input.onchange = () => { const file = input.files?.[0]; input.remove(); void openChosen(file); };
    input.oncancel = () => input.remove();
    input.dataset.fileChooser = '';
    // A picked file can reach `change` seconds after the page regains focus, so a chooser that never says `cancel` is only cleared by the next one.
    document.querySelectorAll<HTMLInputElement>('input[data-file-chooser]').forEach((n) => { n.onchange = null; n.remove(); });
    document.body.append(input);
    input.click();
  }

  async function openChosen(file: File | undefined) {
    if (!file) return;
    try {
      const r = await loadFile(file);
      if (r.type === 'session') uiStore.toast(t('project.sessionRestored').replace('{n}', String(r.count)), 'success');
    } catch (err) {
      uiStore.toast((err as Error).message || t('project.loadError'), 'error');
    }
  }

  function run(action: () => void) {
    onDone();
    action();
  }
</script>

<button role="menuitem" class="fm-item" onclick={() => run(() => { tabManager.createTab(); if (pro && uiStore.isMobile) { proPhoneStage.settle(); uiStore.rightDrawerOpen = false; } onNew?.(); })} data-testid="fm-new">
  <Icon name="file" size={15} /><span>{t('appShell.newProject')}</span>
</button>
<button role="menuitem" class="fm-item" onclick={() => run(() => accountGate.guard('open', chooseFile))} data-testid="fm-open">
  <Icon name="project" size={15} /><span>{t('appShell.openFile')}</span>
</button>
<button role="menuitem" class="fm-item" onclick={() => run(() => examplesUi.open('examples'))} data-testid="tb-open-example">
  <Icon name="examples" size={15} /><span>{t('appShell.openExample')}</span>
</button>
<button role="menuitem" class="fm-item" onclick={() => run(() => examplesUi.open('tutorials'))} data-testid="tb-tutorials">
  <Icon name="solve" size={15} /><span>{t('appShell.tutorials')}</span>
</button>
<button role="menuitem" class="fm-item" onclick={() => run(() => saveProject())} data-testid="fm-save">
  <Icon name="save" size={15} /><span>{t('project.saveTab')}</span>{#if !uiStore.isMobile}<kbd>{mod}+S</kbd>{/if}
</button>
<div class="fm-sep"></div>
<button role="menuitem" class="fm-item" onclick={() => run(onProject)} data-testid="fm-project">
  <Icon name="bars" size={15} /><span>{t('ribbon.project')}…</span>
</button>
{#if pro}
  <button role="menuitem" class="fm-item" onclick={() => run(() => projectSettings.show('data'))} data-testid="tb-project-settings">
    <Icon name="settings" size={15} /><span>{t('appShell.projectSettings')}…</span>
  </button>
{/if}

<style>
  .fm-item {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 10px;
    background: none;
    border: none;
    border-radius: 6px;
    color: var(--st-text);
    font: inherit;
    font-size: 0.82rem;
    text-align: left;
    cursor: pointer;
  }

  .fm-item:hover { background: var(--st-surface-2); }
  .fm-item span { flex: 1; }
  .fm-item kbd { font-family: var(--st-mono); font-size: 0.68rem; color: var(--st-text-3); }

  .fm-sep { height: 1px; margin: 4px 6px; background: var(--st-hair); }

  @media (pointer: coarse) {
    .fm-item { min-height: 44px; font-size: 0.9rem; }
  }
</style>
