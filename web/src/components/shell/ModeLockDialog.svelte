<script lang="ts">
  import { t, tp } from '../../lib/i18n';
  import type { Workspace } from '../../lib/store/workspace-switch';
  import ShellDialog from './ShellDialog.svelte';

  type Props = { current: Workspace; target: Workspace; onUnlock: () => void; onCancel: () => void };
  let { current, target, onUnlock, onCancel }: Props = $props();

  const name = (w: Workspace) => t(w === 'plane' ? 'appShell.modePlane' : w === 'space' ? 'appShell.modeSpace' : 'appShell.modeProfessional');
</script>

<ShellDialog title={tp('modeLock.title', { mode: name(current) })} closeLabel={t('modeLock.keep')} testid="mode-lock-ask" width={400} onClose={onCancel}>
  <p>{tp('modeLock.body', { mode: name(current), target: name(target) })}</p>
  <div class="sd-actions">
    <button class="sd-btn" onclick={onCancel} data-testid="mode-lock-keep">{t('modeLock.keep')}</button>
    <button class="sd-btn sd-go" onclick={onUnlock} data-testid="mode-lock-unlock">{tp('modeLock.unlockTo', { target: name(target) })}</button>
  </div>
</ShellDialog>

<style>
  p { margin: 0; font-size: 0.82rem; line-height: 1.45; color: var(--st-text-2); }
</style>
