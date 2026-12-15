export const RESEARCH_GALLERY = '/research';
export const AUTORESEARCH_PATH = '/autoresearch';

export function isResearchRoute(path: string): boolean {
  return path === RESEARCH_GALLERY || path.startsWith(`${RESEARCH_GALLERY}/`) || path === AUTORESEARCH_PATH || path === `${AUTORESEARCH_PATH}/`;
}
