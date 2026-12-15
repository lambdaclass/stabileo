<script lang="ts">
  import { tPublic as t, tpPublic as tp, publicI18n } from '../../lib/i18n/store.svelte';
  import { applyPageMeta, breadcrumbs, restorePageMeta } from '../../lib/page-meta';
  import {
    DESKTOP_RELEASES_URL, INSTALL_PS1_URL, INSTALL_SH_URL, detectDesktopOs, latestDesktopRelease,
    type DesktopOs, type DesktopRelease,
  } from '../../lib/download/desktop-release';
  import Eyebrow from './Eyebrow.svelte';
  import OpenEditorButton from './OpenEditorButton.svelte';
  import LandingFooter from './LandingFooter.svelte';
  import './landing.css';

  const OS_ORDER: DesktopOs[] = ['mac', 'windows', 'linux'];
  const os = typeof navigator === 'undefined' ? null : detectDesktopOs(navigator as Navigator & { maxTouchPoints?: number });
  let release = $state<DesktopRelease | null | undefined>(undefined);
  $effect(() => { void latestDesktopRelease().then((r) => (release = r)); });

  const primary = $derived(release && os ? release.installers.find((i) => i.os === os) : undefined);
  const others = $derived(release ? OS_ORDER.flatMap((o) => release!.installers.filter((i) => i.os === o && i !== primary)) : []);
  const date = $derived(release?.date ? new Date(release.date).toLocaleDateString(publicI18n.locale, { year: 'numeric', month: 'long', day: 'numeric' }) : '');
  const commands = [
    { os: 'mac' as const, line: `curl -fsSL ${INSTALL_SH_URL} | sh` },
    { os: 'windows' as const, line: `irm ${INSTALL_PS1_URL} | iex` },
    { os: 'linux' as const, line: `curl -fsSL ${INSTALL_SH_URL} | sh` },
  ];
  const command = $derived(commands.find((c) => c.os === (os ?? 'mac'))!);
  let copied = $state(false);
  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); copied = true; setTimeout(() => (copied = false), 2000); } catch { copied = false; }
  }

  $effect(() => {
    applyPageMeta({
      title: t('landing.downloadMetaTitle'),
      description: t('landing.downloadMetaDescription'),
      locale: publicI18n.locale,
      path: '/download',
      graph: [breadcrumbs(publicI18n.locale, [['Stabileo', '/'], [t('landing.navDownload'), '/download']])],
    });
    return () => restorePageMeta();
  });
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="landing download-site" tabindex="0">
  <section class="sec sec--ink dl-hero" aria-labelledby="dl-title" data-testid="download-page">
    <div class="wrap">
      <Eyebrow n="" label={t('landing.downloadEyebrow')} />
      <h1 id="dl-title">{t('landing.downloadTitle')}</h1>
      <p class="lead">{t('landing.downloadLead')}</p>

      <div class="dl-primary">
        {#if os === null}
          <p class="dl-note" data-testid="download-phone">{t('landing.downloadPhone')}</p>
          <OpenEditorButton class="btn btn-primary btn-lg">{t('landing.downloadOpenWeb')}</OpenEditorButton>
        {:else if release === undefined}
          <p class="dl-note" role="status">{t('landing.downloadLoading')}</p>
        {:else if release === null}
          <p class="dl-note">{t('landing.downloadUnavailable')}</p>
          <a class="btn btn-primary btn-lg" href={DESKTOP_RELEASES_URL} rel="noopener" data-testid="download-releases">{t('landing.downloadReleases')}</a>
        {:else if primary}
          <a class="btn btn-primary btn-lg" href={primary.url} download data-testid="download-primary" data-os={primary.os}>{tp('landing.downloadFor', { os: t(`landing.downloadOs.${primary.os}`) })}</a>
          <p class="dl-meta" data-testid="download-version">{tp('landing.downloadVersion', { version: release.version })}{#if date} · {date}{/if} · {t(`landing.downloadKind.${primary.kind}`)}</p>
        {/if}
      </div>
    </div>
  </section>

  <section class="sec dl-body">
    <div class="wrap dl-grid">
      {#if release}
        <div class="dl-card" data-testid="download-others">
          <h2>{t('landing.downloadOthers')}</h2>
          <ul class="dl-list">
            {#each others as i (i.file)}
              <li><a href={i.url} download data-testid="download-{i.os}-{i.kind}"><b>{t(`landing.downloadOs.${i.os}`)}</b> · {t(`landing.downloadKind.${i.kind}`)}</a></li>
            {/each}
          </ul>
          <p class="dl-small"><a href={release.checksums} rel="noopener">{t('landing.downloadChecksums')}</a> · <a href={release.page} rel="noopener">{t('landing.downloadNotes')}</a> · <a href={DESKTOP_RELEASES_URL} rel="noopener">{t('landing.downloadReleases')}</a></p>
        </div>
      {/if}

      <div class="dl-card">
        <h2>{t('landing.downloadCommandTitle')}</h2>
        <div class="dl-command">
          <code data-testid="download-command">{command.line}</code>
          <button type="button" class="btn btn-ghost" onclick={() => copy(command.line)}>{t(copied ? 'landing.downloadCopied' : 'landing.downloadCopy')}</button>
        </div>
        <p class="dl-small">{t('landing.downloadCommandHint')}</p>
      </div>

      <div class="dl-card">
        <h2>{t('landing.downloadOfflineTitle')}</h2>
        <p>{t('landing.downloadOffline')}</p>
        <h2>{t('landing.downloadOnlineTitle')}</h2>
        <p>{t('landing.downloadOnline')}</p>
      </div>

      <div class="dl-card">
        <h2>{t('landing.downloadUpdatesTitle')}</h2>
        <p>{t('landing.downloadUpdates')}</p>
      </div>

      <div class="dl-card">
        <h2>{t('landing.downloadFirstOpenTitle')}</h2>
        <p class="dl-small">{t('landing.downloadBeta')}</p>
        <ul class="dl-steps">
          {#each OS_ORDER as o (o)}<li class:mine={o === os}>{t(`landing.downloadFirstOpen.${o}`)}</li>{/each}
        </ul>
      </div>

      <div class="dl-card">
        <h2>{t('landing.downloadRequirementsTitle')}</h2>
        <p>{t('landing.downloadRequirements')}</p>
        <p class="dl-small"><a href="https://github.com/lambdaclass/stabileo" rel="noopener">{t('landing.downloadSource')}</a></p>
      </div>
    </div>
  </section>

  <LandingFooter />
</div>

<style>
  .dl-hero h1 { margin: 0.4rem 0 0.8rem; }
  .dl-primary { display: flex; flex-direction: column; align-items: flex-start; gap: 0.6rem; margin-top: 1.6rem; }
  .dl-meta, .dl-note { margin: 0; color: var(--st-text-2); font-size: 0.9rem; }
  .dl-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(19rem, 1fr)); gap: 1.2rem; }
  .dl-card { padding: 1.2rem 1.4rem; border: 1px solid var(--st-hair-strong); border-radius: 8px; background: var(--st-surface); }
  .dl-card h2 { margin: 0 0 0.6rem; font-size: 1.05rem; }
  .dl-card h2 + p + h2 { margin-top: 1.1rem; }
  .dl-card p { margin: 0; line-height: 1.55; color: var(--st-text-2); }
  .dl-list { margin: 0 0 0.8rem; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 0.5rem; }
  .dl-list a { color: var(--st-text); text-decoration: none; }
  .dl-list a:hover { color: var(--st-accent); }
  .dl-small { margin-top: 0.7rem !important; font-size: 0.85rem; }
  .dl-small a { color: var(--st-interactive); }
  .dl-command { display: flex; align-items: center; gap: 0.6rem; margin-bottom: 0.4rem; }
  .dl-command code { flex: 1; min-width: 0; overflow-x: auto; padding: 0.55rem 0.7rem; border-radius: 6px; background: var(--st-bg); font-family: var(--st-mono); font-size: 0.8rem; white-space: nowrap; }
  .dl-steps { margin: 0.6rem 0 0; padding-left: 1.1rem; display: flex; flex-direction: column; gap: 0.45rem; color: var(--st-text-2); line-height: 1.5; }
  .dl-steps .mine { color: var(--st-text); }
</style>
