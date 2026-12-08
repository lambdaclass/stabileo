/** The landing heading split into its sentences, each keeping the space that follows it except after a CJK full stop. */
export function headingSentences(text: string): string[] {
  const parts = text.split(/(?<=[.。])\s*(?=\S)/);
  return parts.map((part, i) => (i < parts.length - 1 && !part.endsWith('。') ? `${part} ` : part));
}
