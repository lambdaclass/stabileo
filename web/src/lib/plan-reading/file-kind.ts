export type PlanFileKind = 'dxf' | 'dwg' | 'pdf' | 'image';

export function planFileKind(file: File): PlanFileKind | null {
  const name = file.name.toLowerCase();
  if (name.endsWith('.dxf')) return 'dxf';
  if (name.endsWith('.dwg')) return 'dwg';
  if (name.endsWith('.pdf') || file.type === 'application/pdf') return 'pdf';
  if (/^image\/(png|jpeg|webp)$/.test(file.type)) return 'image';
  return null;
}
