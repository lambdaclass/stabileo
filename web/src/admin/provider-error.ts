import { ApiError } from '../lib/api/client';
import { fillCopy } from './autoresearch-copy';
import { adminErrorText } from './error-text';
import type { LimitCopy } from './limit-copy';
import type { ProviderCopy } from './provider-copy';

export function providerErrorText(error: unknown, copy: ProviderCopy): string {
  if (error instanceof ApiError && copy.errors[error.code]) return copy.errors[error.code]!;
  return adminErrorText(error);
}

export function limitErrorText(error: unknown, copy: LimitCopy): string {
  if (!(error instanceof ApiError) || !copy.errors[error.code]) return adminErrorText(error);
  const reason = error.details.reason?.[0];
  return fillCopy(copy.errors[error.code]!, { reason: (reason && copy.reasons[reason]) || '—' });
}
