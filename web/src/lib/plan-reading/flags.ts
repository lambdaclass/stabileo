/** The app's own flags are stored as `key|param` and translated when shown; the AI's are its own sentence. */
import { t, tp } from '../i18n';

export const flagText = (key: string, param = ''): string => `${key}|${param}`;

export function flagShown(text: string): string {
  if (!text.startsWith('planRead.')) return text;
  const bar = text.indexOf('|');
  const key = bar < 0 ? text : text.slice(0, bar);
  if (bar < 0) return t(key);
  // A parameter written `use:<room use>` is shown as that use's name in the person's language, `t:<key>` as that key's text.
  const [p = '', q = ''] = text.slice(bar + 1).split('|').map((v) => (v.startsWith('use:') ? t(`planRead.use.${v.slice(4)}`) : v.startsWith('t:') ? t(v.slice(2)) : v));
  return p ? tp(key, { p, q }) : t(key);
}
