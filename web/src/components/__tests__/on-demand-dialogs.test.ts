import { render } from 'svelte/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import ReproduceDialog from '../ReproduceDialog.svelte';

const SRC = join(__dirname, '../..');
const app = readFileSync(join(SRC, 'App.svelte'), 'utf8');

describe('dialogs and pages the editor opens on request are loaded on request', () => {
  it.each(['CadImportWizard', 'ReproduceDialog', 'LandingPage', 'AiDrawer'])('App.svelte does not import %s statically', (name) => {
    expect(app).not.toMatch(new RegExp(`^\\s*import ${name} from`, 'm'));
  });

  it('the CAD wizard and the reproduce dialog are imported when asked for, and a failed download is reported and can be asked for again', () => {
    expect(app).toContain("void import('./components/CadImportWizard.svelte').then((m) => { CadImportWizard = m.default; }, () => {");
    expect(app).toContain('{#if showCadWizard && CadImportWizard}');
    expect(app).toContain("void import('./components/ReproduceDialog.svelte').then((m) => { ReproduceDialog = m.default; }, () => uiStore.toast(t('landing.loadFailed'), 'error'));");
    expect(app).toContain('{#if ReproduceDialog}<ReproduceDialog initiallyOpen />{/if}');
  });

  it('the landing is drawn from the page the public router loaded', () => {
    expect(app).toContain('{#if publicPage}{@const Landing = publicPage}<Landing path={blogPath} />{/if}');
  });

  it('the basic panel imports the assistant when its tab is drawn', () => {
    const panel = readFileSync(join(SRC, 'components/ribbon/BasicPanel.svelte'), 'utf8');
    expect(panel).not.toMatch(/^\s*import AiDrawer from/m);
    expect(panel).toContain("{#await import('../AiDrawer.svelte') then { default: AiDrawer }}<AiDrawer docked />{:catch}<p role=\"alert\">{t('landing.loadFailed')}</p>{/await}");
  });

  it('the reproduce dialog is closed when mounted, and open when mounted by the request for it', () => {
    expect(render(ReproduceDialog).body).not.toContain('role="dialog"');
    expect(render(ReproduceDialog, { props: { initiallyOpen: true } }).body).toContain('role="dialog"');
  });
});
