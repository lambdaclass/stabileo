/**
 * A flag's text: the app's own as an i18n key and one parameter (`key|param`), translated when shown,
 * or the AI's sentence as it wrote it, in the person's language.
 */
import { t, tp } from '../i18n';

export const flagText = (key: string, param = ''): string => `${key}|${param}`;

export function flagShown(text: string): string {
  if (!text.startsWith('planRead.')) return text;
  const bar = text.indexOf('|');
  const key = bar < 0 ? text : text.slice(0, bar);
  const p = bar < 0 ? '' : text.slice(bar + 1);
  return p ? tp(key, { p }) : t(key);
}
