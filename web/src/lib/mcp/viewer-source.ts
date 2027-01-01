/** The built viewer page, as the server process found it; tests and the browser have none. */
let source: (() => string) | null = null;

export function setViewerSource(read: () => string): void {
  source = read;
}

export function viewerPage(): string | null {
  return source ? source() : null;
}
