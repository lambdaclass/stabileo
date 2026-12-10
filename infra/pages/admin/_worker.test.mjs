import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { createWorker } from './_worker.js';

const SECURITY = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
};

class FakeAssets {
  constructor(files) {
    this.files = new Map(Object.entries(files));
    this.requested = [];
  }

  async fetch(request) {
    const { pathname } = new URL(request.url);
    this.requested.push(pathname);

    if (pathname === '/index.html') return this.#redirect('/');
    if (pathname.endsWith('/index.html')) return this.#redirect(pathname.slice(0, -'/index.html'.length));
    if (pathname.endsWith('.html')) return this.#redirect(pathname.slice(0, -'.html'.length));

    const exact = this.#get(pathname);
    if (exact !== undefined) return this.#serve(exact);

    if (pathname.endsWith('/')) {
      const index = this.#get(pathname + 'index.html');
      if (index !== undefined) return this.#serve(index);
    } else {
      const html = this.#get(pathname + '.html');
      if (html !== undefined) return this.#serve(html);
      if (pathname !== '/' && this.#get(pathname + 'index.html') !== undefined) {
        return this.#redirect(pathname + '/');
      }
    }

    return this.#miss(pathname);
  }

  #get(key) {
    return this.files.get(key);
  }

  #serve(file) {
    const body = typeof file === 'string' ? file : file.body;
    const contentType = typeof file === 'string' ? 'text/plain' : file.contentType;
    return this.#response(body, { 'content-type': contentType });
  }

  #redirect(location) {
    return this.#response(null, { location }, 308);
  }

  #miss(pathname) {
    const segments = pathname.split('/');
    for (let i = segments.length - 2; i >= 0; i--) {
      const dir = segments.slice(0, i + 1).join('/') + '/';
      const file = this.#get(dir + '404.html');
      if (file !== undefined) {
        const body = typeof file === 'string' ? file : file.body;
        const contentType = typeof file === 'string' ? 'text/plain' : file.contentType;
        return this.#response(body, { 'content-type': contentType }, 404);
      }
    }
    const index = this.#get('/index.html');
    if (index !== undefined) return this.#serve(index);
    return this.#response('<!DOCTYPE html><html><body>Asset not found</body></html>', { 'content-type': 'text/html' }, 404);
  }

  #response(body, headers, status = 200) {
    const response = new Response(body, { status, headers });
    Object.defineProperty(response.headers, 'set', {
      value() {
        throw new TypeError('Cannot mutate immutable headers');
      },
    });
    return response;
  }
}

function envFor(files) {
  return { ASSETS: new FakeAssets(files) };
}

function adminEnv() {
  return envFor({ '/admin.html': { body: 'ADMIN-SHELL', contentType: 'text/html' } });
}

function assertSecurityHeaders(response, noindex = false) {
  for (const [name, value] of Object.entries(SECURITY)) {
    assert.equal(response.headers.get(name), value, `missing ${name}`);
  }
  assert.equal(response.headers.get('X-Robots-Tag'), noindex ? 'noindex, nofollow' : null);
}

test('unknown non-dot path serves /admin.html', async () => {
  const env = adminEnv();
  const response = await createWorker({ noindex: false }).fetch(new Request('http://localhost/some/route'), env);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'ADMIN-SHELL');
  assert.match(response.headers.get('content-type'), /text\/html/);
  assert.equal(response.headers.get('Cache-Control'), 'no-cache');
  assert.deepEqual(env.ASSETS.requested, ['/admin']);
  assertSecurityHeaders(response);
});

test('root serves the admin shell', async () => {
  const env = adminEnv();
  const response = await createWorker({ noindex: false }).fetch(new Request('http://localhost/'), env);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'ADMIN-SHELL');
  assert.deepEqual(env.ASSETS.requested, ['/admin']);
  assertSecurityHeaders(response);
});

test('fallback strips query and fragment', async () => {
  const env = adminEnv();
  await createWorker({ noindex: false }).fetch(new Request('http://localhost/reports?tab=1#notes'), env);
  assert.deepEqual(env.ASSETS.requested, ['/admin']);
});

test('existing /assets/ file is served with immutable caching', async () => {
  const env = envFor({ '/assets/app-1.js': { body: 'ASSET-BODY', contentType: 'application/javascript' } });
  const response = await createWorker({ noindex: false }).fetch(new Request('http://localhost/assets/app-1.js'), env);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'ASSET-BODY');
  assert.equal(response.headers.get('content-type'), 'application/javascript');
  assert.equal(response.headers.get('Cache-Control'), 'public, max-age=31536000, immutable');
  assert.deepEqual(env.ASSETS.requested, ['/assets/app-1.js']);
  assertSecurityHeaders(response);
});

test('asset request resolves by pathname and ignores query', async () => {
  const env = envFor({ '/assets/app-1.js': 'ASSET-BODY' });
  const response = await createWorker({ noindex: false }).fetch(new Request('http://localhost/assets/app-1.js?v=2'), env);
  assert.equal(await response.text(), 'ASSET-BODY');
  assert.deepEqual(env.ASSETS.requested, ['/assets/app-1.js']);
});

test('missing /assets/ file answers 404 text/plain, never the shell', async () => {
  const env = adminEnv();
  const response = await createWorker({ noindex: false }).fetch(new Request('http://localhost/assets/missing.js'), env);
  assert.equal(response.status, 404);
  assert.equal(response.headers.get('content-type'), 'text/plain');
  assert.equal(await response.text(), 'Not Found');
  assert.deepEqual(env.ASSETS.requested, ['/assets/missing.js']);
  assertSecurityHeaders(response);
});

test('existing dot path is served from assets', async () => {
  const env = envFor({
    '/admin.html': { body: 'ADMIN-SHELL', contentType: 'text/html' },
    '/favicon.svg': { body: '<svg/>', contentType: 'image/svg+xml' },
  });
  const response = await createWorker({ noindex: false }).fetch(new Request('http://localhost/favicon.svg'), env);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), '<svg/>');
  assert.equal(response.headers.get('Cache-Control'), null);
  assert.deepEqual(env.ASSETS.requested, ['/favicon.svg']);
  assertSecurityHeaders(response);
});

test('missing dot path returns 404, not the admin shell', async () => {
  const env = adminEnv();
  const response = await createWorker({ noindex: false }).fetch(new Request('http://localhost/missing.css'), env);
  assert.equal(response.status, 404);
  assert.match(await response.text(), /Asset not found/);
  assertSecurityHeaders(response);
});

test('html responses are no-cache', async () => {
  const env = adminEnv();
  const response = await createWorker({ noindex: false }).fetch(new Request('http://localhost/admin.html'), env);
  assert.equal(response.headers.get('Cache-Control'), 'no-cache');
  assert.equal(response.headers.get('X-Robots-Tag'), null);
});

test('noindex adds X-Robots-Tag to asset, fallback and missing-asset responses', async () => {
  const env = envFor({
    '/admin.html': { body: 'ADMIN-SHELL', contentType: 'text/html' },
    '/assets/app.js': { body: 'ASSET-BODY', contentType: 'application/javascript' },
  });
  const worker = createWorker({ noindex: true });
  const asset = await worker.fetch(new Request('http://localhost/assets/app.js'), env);
  const fallback = await worker.fetch(new Request('http://localhost/x'), env);
  const missing = await worker.fetch(new Request('http://localhost/assets/none.js'), env);
  assert.equal(asset.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  assert.equal(fallback.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  assert.equal(missing.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  assertSecurityHeaders(asset, true);
  assertSecurityHeaders(fallback, true);
  assertSecurityHeaders(missing, true);
});

test('index mode omits X-Robots-Tag', async () => {
  const env = adminEnv();
  const response = await createWorker({ noindex: false }).fetch(new Request('http://localhost/x'), env);
  assert.equal(response.headers.get('X-Robots-Tag'), null);
});

test('default export disables robots blocking', async () => {
  const env = adminEnv();
  const response = await worker.fetch(new Request('http://localhost/x'), env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('X-Robots-Tag'), null);
  assertSecurityHeaders(response);
});

test('ASSETS response headers are immutable and can be copied before mutation', async () => {
  const env = envFor({ '/favicon.svg': { body: '<svg/>', contentType: 'image/svg+xml' } });
  const response = await env.ASSETS.fetch(new Request('http://localhost/favicon.svg'));
  assert.throws(() => response.headers.set('X-Test', '1'), TypeError);
  const copy = new Response(response.body, response);
  copy.headers.set('X-Test', '1');
  assert.equal(copy.headers.get('X-Test'), '1');
});

test('unknown nested route is served from the admin shell via /admin', async () => {
  const env = adminEnv();
  const response = await createWorker({ noindex: false }).fetch(new Request('http://localhost/users/42'), env);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'ADMIN-SHELL');
  assert.equal(response.headers.get('Cache-Control'), 'no-cache');
  assert.deepEqual(env.ASSETS.requested, ['/admin']);
  assertSecurityHeaders(response);
});

test('missing /assets/ file stays 404 text/plain when the shell falls back in SPA mode', async () => {
  const env = envFor({
    '/admin.html': { body: 'ADMIN-SHELL', contentType: 'text/html' },
    '/index.html': { body: 'ADMIN-SHELL', contentType: 'text/html' },
  });
  const response = await createWorker({ noindex: false }).fetch(new Request('http://localhost/assets/x.js'), env);
  assert.equal(response.status, 404);
  assert.equal(response.headers.get('content-type'), 'text/plain');
  assert.equal(await response.text(), 'Not Found');
  assert.deepEqual(env.ASSETS.requested, ['/assets/x.js']);
  assertSecurityHeaders(response);
});
