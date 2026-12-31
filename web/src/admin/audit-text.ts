import { i18n, t, tp } from '../lib/i18n';
import type { AuditEntry } from '../lib/api/admin';
import { fromApi } from './active-definition.svelte';
import { definitionCopy, definitionRule } from './definition-copy';
import { fmtOverview } from './overview-copy';
import { autoresearchCopy, fillCopy } from './autoresearch-copy';
import { usd } from './provider-text';
import { formatTokens } from '../lib/ai/balance-format';

const SETTING_LABEL: Record<string, string> = {
  user_login_enabled: 'admin.settings.userLogin',
  usage_telemetry_enabled: 'admin.settings.usageTelemetry',
  cloud_projects_enabled: 'admin.settings.cloudProjects',
  save_requires_account: 'admin.settings.saveRequiresAccount',
  assignments_enabled: 'admin.settings.assignments',
  editor_requires_account: 'admin.settings.editorRequiresAccount',
  cloud_projects_limit: 'admin.settings.projectLimit',
  ai_service_enabled: 'admin.settings.aiService',
  ai_purchases_enabled: 'admin.settings.aiPurchases',
  ai_margin_percent: 'admin.settings.aiMargin',
  ai_token_value_micros: 'admin.settings.aiTokenValue',
  ai_markup_percent: 'admin.settings.aiMarkup',
  ai_signup_grant_micros: 'admin.settings.aiSignupGrant',
};

function text(value: unknown): string {
  return value === undefined || value === null ? '' : String(value);
}

function settingChange(key: string, value: unknown): string {
  const name = SETTING_LABEL[key] ? t(SETTING_LABEL[key]) : key;
  if (typeof value === 'boolean') return tp(value ? 'admin.audit.s.turnedOn' : 'admin.audit.s.turnedOff', { name });
  return tp('admin.audit.s.setTo', { name, value: text(value) });
}

/** One sentence for what an admin did, from the action and its recorded details. */
export function auditSentence(entry: AuditEntry): string {
  const d = entry.details ?? {};
  switch (entry.action) {
    case 'account.disable': return tp('admin.audit.s.disable', { email: text(d.email) });
    case 'account.enable': return tp('admin.audit.s.enable', { email: text(d.email) });
    case 'account.force_logout': return tp('admin.audit.s.forceLogout', { email: text(d.email), n: text(d.revoked ?? 0) });
    case 'allowlist.add': return tp('admin.audit.s.allowlistAdd', { email: text(d.email) });
    case 'allowlist.remove': return tp('admin.audit.s.allowlistRemove', { email: text(d.email) });
    case 'feedback.status':
      return tp('admin.audit.s.feedback', {
        status: t(`admin.feedback.status.${text(d.status)}`),
        excerpt: text(d.excerpt) || '…',
      });
    case 'ai.model':
      return tp('admin.audit.s.aiModel', { model: text(d.model) });
    case 'ai.monitor':
      return t('admin.audit.s.aiMonitor');
    case 'ai.limit': return tp('admin.audit.s.aiLimit', { from: usd(d.from), to: usd(d.to) });
    case 'ai.limit_settled':
      return tp(d.status === 'confirmed' ? 'admin.audit.s.aiLimitMade' : 'admin.audit.s.aiLimitNotMade', { to: usd(d.to) });
    case 'ai.limit_raise':
      return d.enabled ? tp('admin.audit.s.aiLimitRaise', { cap: usd(d.period_cap_micros) }) : t('admin.audit.s.aiLimitRaiseOff');
    case 'ai.grant':
      return tp('admin.audit.s.aiGrant', { amount: formatTokens(Number(d.amount_micros ?? 0), 'en'), note: text(d.note) });
    case 'account.annotate':
      return tp('admin.audit.s.annotate', { fields: (Array.isArray(d.fields) ? d.fields : Object.keys(d)).join(', ') || '—' });
    case 'institution.create': return tp('admin.audit.s.institutionCreate', { name: text(d.name) });
    case 'institution.update': return tp('admin.audit.s.institutionUpdate', { name: text(d.name) });
    case 'institution.remove': return tp('admin.audit.s.institutionRemove', { name: text(d.name) });
    case 'project.research_download': return tp('admin.audit.s.researchDownload', { name: text(d.name) });
    case 'ad_spend.create': return tp('admin.audit.s.adSpendCreate', { campaign: text(d.campaign), amount: text(d.amount), currency: text(d.currency) });
    case 'ad_spend.delete': return tp('admin.audit.s.adSpendDelete', { campaign: text(d.campaign), amount: text(d.amount), currency: text(d.currency) });
    case 'ad_spend.import': return tp('admin.audit.s.adSpendImport', { lines: text(d.lines), channel: text(d.channel) });
    case 'autoresearch.config': return tp('admin.audit.s.autoresearchConfig', { fields: Object.keys(d).join(', ') || '—' });
    case 'autoresearch.key_set': return tp('admin.audit.s.autoresearchKeySet', { provider: text(d.provider), hint: text(d.hint) });
    case 'autoresearch.key_clear': return tp('admin.audit.s.autoresearchKeyClear', { provider: text(d.provider) });
    case 'autoresearch.worker_token_rotate': return tp('admin.audit.s.autoresearchWorkerRotate', { hint: text(d.hint) });
    case 'autoresearch.worker_token_revoke': return t('admin.audit.s.autoresearchWorkerRevoke');
    case 'autoresearch.run_enqueue': return tp('admin.audit.s.autoresearchRunEnqueue', { preset: text(d.preset), problem: text(d.problem) });
    case 'autoresearch.batch_enqueue': return tp('admin.audit.s.autoresearchBatchEnqueue', { count: text(d.enqueued_count ?? 0), preset: text(d.preset) });
    case 'autoresearch.run_priority': return tp('admin.audit.s.autoresearchRunPriority', { problem: text(d.problem), priority: text(d.priority) });
    case 'autoresearch.run_requeue': return tp('admin.audit.s.autoresearchRunRequeue', { preset: text(d.preset), problem: text(d.problem) });
    case 'autoresearch.run_cancel': return tp('admin.audit.s.autoresearchRunCancel', { preset: text(d.preset), problem: text(d.problem) });
    case 'autoresearch.submission_triage':
      return fillCopy(autoresearchCopy(i18n.locale).auditSubmissionTriage, {
        category: text(d.category),
        status: text(d.status),
      });
    case 'autoresearch.submission_promote':
      return fillCopy(autoresearchCopy(i18n.locale).auditSubmissionPromote, {
        category: text(d.category),
        preset: text(d.preset),
        problem: text(d.problem),
      });
    case 'active_definition.update': return fmtOverview(definitionCopy().audit, { rule: definitionRule(fromApi(d)) });
    case 'settings.update':
      return Object.entries(d).map(([k, v]) => settingChange(k, v)).join(' · ');
    default:
      return `${entry.action} ${JSON.stringify(d)}`;
  }
}
