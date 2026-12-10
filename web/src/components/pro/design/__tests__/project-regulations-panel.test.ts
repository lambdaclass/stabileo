import { render } from 'svelte/server';
import { afterEach, describe, expect, it } from 'vitest';
import ProjectRegulationsPanel from '../ProjectRegulationsPanel.svelte';
import { setLocale } from '../../../../lib/i18n/store.svelte';
import { unifiedPlates } from '../../../../lib/features';

const row = (html: string, role: string) => html.match(new RegExp(`<li data-testid="role-${role}"[\\s\\S]*?</details>`))?.[0] ?? '';
const select = (li: string) => li.match(/<select[\s\S]*?<\/select>/)?.[0] ?? '';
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

  it('lists the edition whose text is not supplied as disabled in its topic, with why in its information', () => {
    setLocale('en');
    const concrete = row(render(ProjectRegulationsPanel).body, 'concrete');
    expect(select(concrete)).toMatch(/<option value="cirsoc-2005"[^>]*disabled/);
    expect(select(concrete)).toContain('CIRSOC 201 (2005) · not available yet');
    expect(concrete).toContain('data-testid="unavailable-cirsoc-2005"');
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
