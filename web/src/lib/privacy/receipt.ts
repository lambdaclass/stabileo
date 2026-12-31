export interface ReceiptFields {
  title: string;
  reference: string;
  receivedAt: string;
  status?: string;
  email?: string;
  locale: string;
  extra?: string[];
}

export const COMPANY_LINE = 'Stabileo SAS · CUIT 30-71936778-6 · Av. del Libertador 498, piso 29, CABA, Argentina · contact@stabileo.com';

/** A plain-text receipt to keep: what was asked, its code and when it arrived. */
export function receiptText(r: ReceiptFields): string {
  let when = r.receivedAt;
  try {
    when = new Date(r.receivedAt).toLocaleString(r.locale, { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' }) + ' (UTC−3)';
  } catch {
    /* an unknown locale keeps the ISO time */
  }
  return [r.title, '', r.reference, when, r.status ?? '', r.email ?? '', '', ...(r.extra ?? []), '', COMPANY_LINE]
    .filter((line, i, all) => line !== '' || all[i - 1] !== '')
    .join('\n');
}

export function downloadText(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
