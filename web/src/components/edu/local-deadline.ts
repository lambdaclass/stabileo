const pad = (n: number) => String(n).padStart(2, '0');

export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromLocalInput(value: string, original?: string | null): string | null {
  if (!value) return null;
  if (original && toLocalInput(original) === value) return original;
  const d = new Date(value);
  if (!Number.isFinite(d.getTime()) || toLocalInput(d.toISOString()) !== value) return null;
  const tomorrow = new Date(d);
  tomorrow.setDate(d.getDate() + 1);
  const overlap = tomorrow.getTimezoneOffset() - d.getTimezoneOffset();
  if (overlap > 0 && toLocalInput(new Date(d.getTime() + overlap * 60_000).toISOString()) === value) return null;
  return d.toISOString();
}
