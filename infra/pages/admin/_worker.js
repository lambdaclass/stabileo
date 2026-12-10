const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
};

function applySecurity(headers, noindex) {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value);
  if (noindex) headers.set('X-Robots-Tag', 'noindex, nofollow');
}

function withSecurity(response, noindex, extra) {
  const headers = new Headers(response.headers);
  applySecurity(headers, noindex);
  if (extra) {
    for (const [name, value] of Object.entries(extra)) headers.set(name, value);
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function notFound(noindex) {
  const headers = new Headers({ 'content-type': 'text/plain' });
  applySecurity(headers, noindex);
  return new Response('Not Found', { status: 404, headers });
}

function isShellFallback(response) {
  const type = response.headers.get('content-type') || '';
  return response.status === 200 && type.includes('text/html');
}

function cacheFor(pathname) {
  if (pathname.startsWith('/assets/')) return { 'Cache-Control': 'public, max-age=31536000, immutable' };
  if (pathname.endsWith('.html')) return { 'Cache-Control': 'no-cache' };
  return undefined;
}

export function createWorker({ noindex }) {
  return {
    async fetch(request, env) {
      const { pathname } = new URL(request.url);
      if (pathname.startsWith('/assets/')) {
        const asset = await env.ASSETS.fetch(request);
        if (asset.status === 404 || isShellFallback(asset)) return notFound(noindex);
        return withSecurity(asset, noindex, cacheFor(pathname));
      }
      if (pathname.endsWith('.html')) {
        const pretty = pathname.endsWith('/index.html')
          ? pathname.slice(0, -'/index.html'.length) || '/'
          : pathname.slice(0, -'.html'.length);
        const asset = await env.ASSETS.fetch(new Request(new URL(pretty, request.url)));
        return withSecurity(asset, noindex, { 'Cache-Control': 'no-cache' });
      }
      if (pathname.includes('.')) {
        const asset = await env.ASSETS.fetch(request);
        if (isShellFallback(asset)) return notFound(noindex);
        return withSecurity(asset, noindex, cacheFor(pathname));
      }
      const asset = await env.ASSETS.fetch(new Request(new URL('/admin', request.url)));
      return withSecurity(asset, noindex, { 'Cache-Control': 'no-cache' });
    },
  };
}

export default createWorker({ noindex: false });
