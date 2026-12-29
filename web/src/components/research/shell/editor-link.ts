import metadata from 'virtual:result-change-metadata?research-page';

/** What a fresh, unsolved project carries, so the editor solves it instead of flagging results from an unknown version. */
export function freshStamp() {
  return { resultsVersion: metadata.currentResultsVersion, resultsSchemaVersion: 1, analyses: [] };
}

export async function compactHash(model: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(model));
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = '';
  for (let i = 0; i < compressed.length; i += 0x8000) binary += String.fromCharCode(...compressed.subarray(i, i + 0x8000));
  return '#data=2.' + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Opens the editor on a compact model in a new tab, or in this one when pop-ups are blocked. */
export async function openInEditor(model: { m?: string }): Promise<void> {
  const popup = window.open('about:blank', '_blank');
  if (popup) popup.opener = null;
  try {
    const route = model.m === 'pro' ? 'app' : 'app/basic';
    const url = `${import.meta.env.BASE_URL}${route}${location.search.includes('e2e=1') ? '?e2e=1' : ''}${await compactHash(model)}`;
    if (popup) popup.location.href = url; else location.href = url;
  } catch (error) {
    popup?.close();
    throw error;
  }
}
