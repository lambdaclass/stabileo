import { t, tp } from '../lib/i18n';
import type { AuditEntry } from '../lib/api/admin';
import { formatBalance } from '../lib/ai/balance-format';

const SETTING_LABEL: Record<string, string> = {
  user_login_enabled: 'admin.settings.userLogin',
  usage_telemetry_enabled: 'admin.settings.usageTelemetry',
  cloud_projects_enabled: 'admin.settings.cloudProjects',
  save_requires_account: 'admin.settings.saveRequiresAccount',
  editor_requires_account: 'admin.settings.editorRequiresAccount',
  cloud_projects_limit: 'admin.settings.projectLimit',
  ai_service_enabled: 'admin.settings.aiService',
  ai_purchases_enabled: 'admin.settings.aiPurchases',
  ai_margin_percent: 'admin.settings.aiMargin',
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
      return tp('admin.audit.s.aiModel', { provider: text(d.provider), model: text(d.model) });
    case 'ai.grant':
      return tp('admin.audit.s.aiGrant', { amount: formatBalance(Number(d.amount_micros ?? 0), 'en'), note: text(d.note) });
    case 'account.annotate':
      return tp('admin.audit.s.annotate', { fields: (Array.isArray(d.fields) ? d.fields : Object.keys(d)).join(', ') || '—' });
    case 'institution.create': return tp('admin.audit.s.institutionCreate', { name: text(d.name) });
    case 'institution.update': return tp('admin.audit.s.institutionUpdate', { name: text(d.name) });
    case 'institution.remove': return tp('admin.audit.s.institutionRemove', { name: text(d.name) });
    case 'project.research_download': return tp('admin.audit.s.researchDownload', { name: text(d.name) });
    case 'ad_spend.create': return tp('admin.audit.s.adSpendCreate', { campaign: text(d.campaign), amount: text(d.amount), currency: text(d.currency) });
    case 'ad_spend.delete': return tp('admin.audit.s.adSpendDelete', { campaign: text(d.campaign), amount: text(d.amount), currency: text(d.currency) });
    case 'ad_spend.import': return tp('admin.audit.s.adSpendImport', { lines: text(d.lines), channel: text(d.channel) });
    case 'settings.update':
      return Object.entries(d).map(([k, v]) => settingChange(k, v)).join(' · ');
    default:
      return `${entry.action} ${JSON.stringify(d)}`;
  }
}
