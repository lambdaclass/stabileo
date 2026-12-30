import { ApiError } from '../lib/api/client';
import { adminErrorText } from './error-text';
import type { ProviderCopy } from './provider-copy';

export function providerErrorText(error: unknown, copy: ProviderCopy): string {
  if (error instanceof ApiError && copy.errors[error.code]) return copy.errors[error.code]!;
  return adminErrorText(error);
}
