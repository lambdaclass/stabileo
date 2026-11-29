<script lang="ts">
  import { t, tp } from '../../lib/i18n';
  import type { Workspace } from '../../lib/store/workspace-switch';

  type Props = { current: Workspace; target: Workspace; onUnlock: () => void; onCancel: () => void };
  let { current, target, onUnlock, onCancel }: Props = $props();

  const name = (w: Workspace) => t(w === 'plane' ? 'appShell.modePlane' : w === 'space' ? 'appShell.modeSpace' : 'appShell.modeProfessional');
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') onCancel(); }} />

<div class="ml-overlay" role="dialog" aria-modal="true" aria-labelledby="ml-title" data-testid="mode-lock-ask">
  <button class="ml-backdrop" aria-label={t('modeLock.keep')} onclick={onCancel}></button>
  <div class="ml-sheet">
    <h3 id="ml-title">{tp('modeLock.title', { mode: name(current) })}</h3>
    <p>{tp('modeLock.body', { mode: name(current), target: name(target) })}</p>
    <div class="ml-actions">
      <button class="ml-btn" onclick={onCancel} data-testid="mode-lock-keep">{t('modeLock.keep')}</button>
      <button class="ml-btn ml-go" onclick={onUnlock} data-testid="mode-lock-unlock">{tp('modeLock.unlockTo', { target: name(target) })}</button>
    </div>
  </div>
</div>

<style>
  .ml-overlay { position: fixed; inset: 0; z-index: 900; display: flex; align-items: center; justify-content: center; }
  .ml-backdrop { position: absolute; inset: 0; background: rgba(0, 0, 0, 0.45); border: none; cursor: default; }
  .ml-sheet {
    position: relative;
    width: min(400px, calc(100vw - 32px));
    padding: 16px 18px;
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-radius: 10px;
    box-shadow: 0 16px 48px rgba(0, 0, 0, 0.45);
  }
  h3 { margin: 0 0 6px; font-family: var(--st-display); font-size: 1rem; color: var(--st-text); }
  p { margin: 0; font-size: 0.82rem; line-height: 1.45; color: var(--st-text-2); }
  .ml-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px; flex-wrap: wrap; }
  .ml-btn {
    padding: 6px 12px;
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    background: var(--st-surface-2);
    color: var(--st-text);
    font: inherit;
    font-size: 0.8rem;
    cursor: pointer;
  }
  .ml-btn:hover { background: var(--st-surface-3); }
  .ml-go { background: var(--st-accent); border-color: var(--st-accent); color: var(--st-text-on-accent); }
  .ml-go:hover { background: var(--st-accent-hover); }
</style>
