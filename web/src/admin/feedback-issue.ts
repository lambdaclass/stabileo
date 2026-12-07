import type { AdminFeedback } from '../lib/api/admin';

const REPO_ISSUES_URL = 'https://github.com/lambdaclass/stabileo/issues/new';
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_RE = /(?<!\w)(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)\d{3,4}[\s.-]?\d{3,4}(?!\w)/g;
const URL_QUERY_RE = /(https?:\/\/[^\s?#]+)\?[^\s#)]+/gi;

export function scrubFeedbackPii(text: string): string {
  return text
    .replace(EMAIL_RE, '[redacted-email]')
    .replace(URL_QUERY_RE, '$1?[redacted]')
    .replace(PHONE_RE, '[redacted-phone]')
    .trim();
}

export function sanitizePagePath(page: string | null | undefined): string {
  if (!page) return 'unknown';
  const trimmed = page.trim();
  if (!trimmed) return 'unknown';
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      return new URL(trimmed).pathname || '/';
    }
  } catch {
    // Fall through to path strip
  }
  const stripped = trimmed.split(/[?#]/)[0]?.trim();
  return stripped ? scrubFeedbackPii(stripped) : 'unknown';
}

export interface FeedbackIssueDraft {
  title: string;
  body: string;
  labels: string;
}

/**
 * Create an editable, PII-scrubbed GitHub issue draft from an admin feedback item.
 * Strips reporter name, email, user-agent, embedded emails/phones, and page query params.
 */
export function buildFeedbackIssueDraft(
  item: Pick<AdminFeedback, 'id' | 'kind' | 'message' | 'page' | 'app_version'>,
): FeedbackIssueDraft {
  const cleaned = scrubFeedbackPii(item.message);
  const firstLine = cleaned.split(/\r?\n/)[0]?.slice(0, 72) || 'User feedback';
  const prefix = item.kind === 'bug' ? 'bug' : item.kind === 'idea' ? 'feat' : 'feedback';
  const title = `[${prefix}] ${firstLine}`;

  const bodyLines = [
    `## User Feedback (\`${item.kind}\`)`,
    '',
    cleaned.slice(0, 1800),
    '',
    '### Context',
    `- Page: \`${sanitizePagePath(item.page)}\``,
    `- App version: \`${item.app_version || 'unknown'}\``,
  ];

  return {
    title,
    body: bodyLines.join('\n'),
    labels: item.kind === 'bug' ? 'bug,user-feedback' : 'enhancement,user-feedback',
  };
}

export function buildGitHubIssueUrlFromDraft(draft: FeedbackIssueDraft): string {
  const qs = new URLSearchParams({
    title: draft.title,
    body: draft.body,
    labels: draft.labels,
  });
  return `${REPO_ISSUES_URL}?${qs.toString()}`;
}

export function buildFeedbackIssueUrl(
  item: Pick<AdminFeedback, 'id' | 'kind' | 'message' | 'page' | 'app_version'>,
): string {
  return buildGitHubIssueUrlFromDraft(buildFeedbackIssueDraft(item));
}
