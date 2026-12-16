import { describe, it, expect, beforeEach } from 'vitest';
import { metricLabel } from '../metric-labels';
import { auditSentence } from '../audit-text';
import { ensureLocale, setLocale } from '../../lib/i18n';
import type { AuditEntry } from '../../lib/api/admin';

beforeEach(() => {
  setLocale('es');
});

const entry = (action: string, details: Record<string, unknown>): AuditEntry =>
  ({ id: '1', action, target_type: null, target_id: null, details, admin: null, inserted_at: '2026-10-28T12:00:00Z' });

describe('metric labels', () => {
  it('names what the app sends in words a reader recognises', () => {
    expect(metricLabel('diagrams', 'moment')).toBe('Momento');
    expect(metricLabel('diagrams', 'deformed')).toBe('Deformada');
    expect(metricLabel('modes', 'basic')).toBe('Básico');
    expect(metricLabel('solve_outcomes', 'ok')).toBe('Sin errores');
    expect(metricLabel('solve_dims', 'true')).toBe('3D');
    expect(metricLabel('exports', 'report-pdf')).toBe('Informe PDF');
    expect(metricLabel('locales', 'pt')).not.toBe('pt');
    expect(metricLabel('advanced', 'pdelta')).not.toBe('pdelta');
    expect(metricLabel('gate_actions', 'editor')).toBe('Abrir el editor');
  });

  it('falls back to a readable form of an unknown value, and keeps versions as sent', () => {
    expect(metricLabel('examples', 'some-new-example')).toBe('Some new example');
    expect(metricLabel('tools', 'brandNewTool')).toBe('Brand new tool');
    expect(metricLabel('versions', '0.3.0')).toBe('0.3.0');
  });
});

describe('audit sentences', () => {
  it('says what an admin did in one sentence', () => {
    expect(auditSentence(entry('account.disable', { email: 'ada@example.com' }))).toBe('Deshabilitó la cuenta ada@example.com');
    expect(auditSentence(entry('account.annotate', { fields: ['company', 'notes'] }))).toBe('Anotó datos de una cuenta: company, notes');
    expect(auditSentence(entry('institution.create', { name: 'FIUBA', domains: ['fi.uba.ar'] }))).toBe('Creó la institución FIUBA');
    expect(auditSentence(entry('allowlist.add', { email: 'bo@lambdaclass.com' }))).toBe('Dio acceso al admin a bo@lambdaclass.com');
    expect(auditSentence(entry('settings.update', { save_requires_account: true, cloud_projects_limit: 3 })))
      .toBe('Prendió «Archivos con cuenta» · Cambió «Proyectos por cuenta» a 3');
    expect(auditSentence(entry('feedback.status', { status: 'done', excerpt: 'Exportar a IFC' })))
      .toBe('Marcó como «Resuelto» el comentario «Exportar a IFC»');
  });

  it('says how much an admin changed an AI balance by, and why', () => {
    expect(auditSentence(entry('ai.grant', { amount_micros: 5_000_000, note: 'prueba interna' })))
      .toBe('Cambió el saldo de IA de una cuenta en 500 tokens (prueba interna)');
    expect(auditSentence(entry('settings.update', { ai_service_enabled: true, ai_margin_percent: 10 })))
      .toBe('Prendió «Stabileo AI como servicio» · Cambió «Margen (%)» a 10');
  });

  it('shows an action it does not know as it was recorded', () => {
    expect(auditSentence(entry('project.purge', { n: 2 }))).toBe('project.purge {"n":2}');
  });
});

it.each(['it', 'en', 'es'] as const)('known wrong result: #2595 — %s identifies the same free-body view in both metrics', async locale => {
  setLocale(locale);
  await ensureLocale(locale);
  expect(metricLabel('diagrams', 'despiece')).toBe(metricLabel('advanced', 'despiece'));
  const labels = { en: 'Free-body view', es: 'Despiece', it: 'Vista a corpo libero' };
  expect(metricLabel('diagrams', 'despiece')).toBe(labels[locale]);
});
