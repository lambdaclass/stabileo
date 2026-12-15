import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import '../../lib/i18n/full-dictionaries';
import AdminSidebar from '../AdminSidebar.svelte';
import AutoresearchCharts from '../AutoresearchCharts.svelte';
import AutoresearchProofModal from '../AutoresearchProofModal.svelte';
import { autoresearchCopy } from '../autoresearch-copy';
import { adminToast } from '../admin-toast.svelte';

describe('Admin overhaul UI components', () => {
  it('renders AdminSidebar with Overview, live Autoresearch queue badge, and unread feedback count', () => {
    const { body } = render(AdminSidebar, {
      props: { unreadFeedback: 4, autoresearchRunning: 2, autoresearchQueued: 5 },
    });
    expect(body).toContain('data-testid="admin-nav-overview"');
    expect(body).toContain('data-testid="admin-nav-users"');
    expect(body).toContain('data-testid="admin-nav-autoresearch"');
    expect(body).toContain('data-testid="admin-nav-unread"');
    expect(body).toContain('data-testid="admin-nav-autoresearch-count"');
    expect(body).toMatch(/admin-nav-autoresearch-count[\s\S]*7<\/span>/);
  });

  it('renders AutoresearchCharts with 14d spend bars and model cost-effectiveness table', () => {
    const { body } = render(AutoresearchCharts, {
      props: {
        daily: [
          { date: '2026-12-06', usd: 0.28, gpu_minutes: 12.0, attempts: 4, proved: 1, runs: 1 },
          { date: '2026-12-07', usd: 0.18, gpu_minutes: 7.1, attempts: 4, proved: 1, runs: 1 },
        ],
        breakdown: [
          { preset: 'vast-goedel-v3-fp8', provider: 'vast', runs: 2, proved: 2, attempts: 8, usd_spent: 0.46, gpu_minutes: 19.1, usd_per_proof: 0.23 },
        ],
        labels: autoresearchCopy('en'),
      },
    });
    expect(body).toContain('data-testid="ar-charts"');
    expect(body).toContain('vast-goedel-v3-fp8');
    expect(body).toContain('$0.23');
    expect(body).toContain('2 proved');
  });

  it('renders AutoresearchProofModal with verified axioms and Lean proof code', () => {
    const { body } = render(AutoresearchProofModal, {
      props: {
        proof: {
          id: 'run-9',
          problem: 'OP-09',
          preset: 'vast-goedel-v3-fp8',
          provider: 'vast',
          status: 'completed',
          proved: true,
          proof_code: 'import Mathlib\ntheorem op09_demo : True := trivial\n',
          axioms: ['propext', 'Classical.choice', 'Quot.sound'],
          output_file: 'AutoresearchOut/OP_09.lean',
          stop_reason: 'proved',
          error_message: null,
          finished_at: '2026-12-07T18:36:20Z',
        },
        onClose: () => {},
        labels: autoresearchCopy('en'),
      },
    });
    expect(body).toContain('data-testid="ar-proof-modal"');
    expect(body).toContain('OP-09');
    expect(body).toContain('theorem op09_demo');
    expect(body).toContain('Classical.choice');
  });

  it('pushes and dismisses admin toasts cleanly', () => {
    adminToast.clear();
    const id = adminToast.push('Queued OP-09', 'ok', 0);
    expect(adminToast.items).toHaveLength(1);
    expect(adminToast.items[0]?.message).toBe('Queued OP-09');
    adminToast.dismiss(id);
    expect(adminToast.items).toHaveLength(0);
  });
});
