import { describe, it, expect, beforeAll } from 'vitest';
import { render } from 'svelte/server';
import type { Acquisition, AcquisitionSummary } from '../../lib/api/marketing-admin';

beforeAll(async () => {
  const { setLocale } = await import('../../lib/i18n');
  setLocale('es');
});

const summary = (over: Partial<AcquisitionSummary>): AcquisitionSummary => ({
  accounts: 0, paid: 0, analyzed: 0, saved: 0, exported: 0, return_eligible: 0, returned: 0, median_hours_to_save: null, ...over,
});

describe('the tutorials panel', () => {
  it('names each walkthrough, its finish rate and the cards it is left on', async () => {
    const { default: TutorialsPanel } = await import('../TutorialsPanel.svelte');
    const { body } = render(TutorialsPanel, {
      props: { rows: [{ tutorial: 'modelling-2d', started: 3, done: 2, left_at: [{ card: '4', count: 1 }] }, { tutorial: 'retired-one', started: 1, done: 0, left_at: [] }] },
    });
    expect(body).toContain('Dibujar una viga');
    expect(body).toContain('67%');
    expect(body).toContain('tarjeta 4 (1)');
    expect(body).toContain('retired-one');
  });

  it('says so when there is nothing yet', async () => {
    const { default: TutorialsPanel } = await import('../TutorialsPanel.svelte');
    expect(render(TutorialsPanel, { props: { rows: [] } }).body).toContain('Todavía no hay datos de tutoriales');
  });
});

describe('the acquisition panel', () => {
  it('shows who activated, and the spend per activated account once that is the basis', async () => {
    const { default: AcquisitionPanel } = await import('../ads/AcquisitionPanel.svelte');
    const { costBasis } = await import('../ads/cost-basis.svelte');
    costBasis.set('activated');
    const row = summary({ accounts: 4, paid: 4, activated: 2, analyzed: 1, median_hours_to_activation: 1.5, spend: [{ currency: 'USD', amount: '10' }] });
    const data: Acquisition = {
      period: { from: '2026-12-01', to: '2026-12-21' },
      totals: row,
      channels: [{ ...row, channel: 'meta' }],
      triggers: [],
      campaigns: [],
      daily: [],
    };
    const { body } = render(AcquisitionPanel, { props: { data } });
    expect(body).toMatch(/data-testid="acquisition-activated"[^>]*>2</);
    expect(body).toContain('se activaron');
    expect(body).toContain('cuenta activada');
    expect(body).toMatch(/50[\s\u00a0]?%/);
    expect(body).toMatch(/data-testid="acquisition-cost"[^>]*>US\$\s?5[.,]00|data-testid="acquisition-cost"[^>]*>5[.,]00\s?US\$/);
    costBasis.set('accounts');
  });
});
