/** The app's own flags are stored as `key|param` and translated when shown; the AI's are its own sentence. */
import { t, tp } from '../i18n';

export const flagText = (key: string, param = ''): string => `${key}|${param}`;

export function flagShown(text: string): string {
  if (!text.startsWith('planRead.')) return text;
  const bar = text.indexOf('|');
  const key = bar < 0 ? text : text.slice(0, bar);
  const p = bar < 0 ? '' : text.slice(bar + 1);
  return p ? tp(key, { p }) : t(key);
}
