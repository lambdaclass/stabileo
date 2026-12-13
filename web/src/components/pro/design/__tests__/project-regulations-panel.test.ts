import { render } from 'svelte/server';
import { afterEach, describe, expect, it } from 'vitest';
import ProjectRegulationsPanel from '../ProjectRegulationsPanel.svelte';
import { setLocale } from '../../../../lib/i18n/store.svelte';
import { unifiedPlates } from '../../../../lib/features';

const row = (html: string, role: string) => html.match(new RegExp(`<li data-testid="role-${role}"[\\s\\S]*?</details>`))?.[0] ?? '';
const select = (li: string) => li.match(/<select[\s\S]*?<\/select>/)?.[0] ?? '';
const editions = (li: string) => li.match(/<select[^>]*data-testid="role-edition-[\s\S]*?<\/select>/)?.[0] ?? '';
const beforeInfo = (li: string) => li.slice(0, li.indexOf('<details'));

describe('the project regulations panel', () => {
  afterEach(() => setLocale('en'));

  it('shows each topic as its name and its list, with the rest behind More information', () => {
    setLocale('en');
    const html = render(ProjectRegulationsPanel).body;
    const concrete = row(html, 'concrete');
    expect(beforeInfo(concrete)).toContain('data-testid="role-select-concrete"');
    for (const id of ['role-purpose-concrete', 'role-state-concrete', 'role-maturity-concrete', 'aggregate-crossref']) {
      expect(beforeInfo(concrete)).not.toContain(`data-testid="${id}"`);
      expect(concrete).toContain(`data-testid="${id}"`);
    }
    expect(concrete).toContain('More information');
    expect(html).not.toContain('data-testid="unavailable-editions"');
  });

  it('offers each code once and its editions beside it, the one whose text is not supplied disabled, with why in its information', () => {
    setLocale('en');
    const concrete = row(render(ProjectRegulationsPanel).body, 'concrete');
    expect(select(concrete)).toContain('>CIRSOC 201</option>');
    expect(select(concrete)).not.toContain('cirsoc-2005');
    expect(editions(concrete)).toMatch(/<option value="cirsoc"[^>]*>2025 · current<\/option>/);
    expect(editions(concrete)).toMatch(/<option value="cirsoc-2005"[^>]*disabled[^>]*>2005 · earlier · not available yet<\/option>/);
    expect(concrete).toContain('data-testid="unavailable-cirsoc-2005"');
  });

  it('offers the concrete and steel codes the sheets design to, and leaves a single-edition code\'s edition fixed', () => {
    setLocale('en');
    const html = render(ProjectRegulationsPanel).body;
    const concrete = select(row(html, 'concrete'));
    const offered = (id: string) => new RegExp(`<option value="${id}"(?![^>]*disabled)[^>]*>`);
    for (const id of ['cirsoc', 'aci-aisc', 'eurocode', 'bs-en1992-1-1', 'ts500-2000']) expect(concrete).toMatch(offered(id));
    const steel = select(row(html, 'steel'));
    for (const id of ['cirsoc301-2018', 'aisc360-22', 'eurocode3']) expect(steel).toMatch(offered(id));
    expect(editions(row(html, 'snow'))).toMatch(/<select[^>]*disabled/);
    expect(html).not.toContain('data-testid="tools-differ-concrete"');
  });

  it('lists the load codes of other countries in every build, offered or shown as not available yet', () => {
    setLocale('es');
    const wind = select(row(render(ProjectRegulationsPanel).body, 'wind'));
    expect(wind).toContain('value="en1991-1-4"');
    expect(wind).toContain('value="asce7-22-wind"');
    if (unifiedPlates()) for (const id of ['en1991-1-4', 'en1991-1-4-uk', 'asce7-22-wind', 'ts498-1997-wind']) expect(wind).toMatch(new RegExp(`<option value="${id}">`));
    else expect(wind).toMatch(/<option value="en1991-1-4"[^>]*disabled/);
  });
});
