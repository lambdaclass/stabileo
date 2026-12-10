import test from "node:test";
import assert from "node:assert/strict";
import { createWorker } from "./_worker.js";

const ASSET = (body, type = "text/html; charset=utf-8") => ({ body, type });

class FakeAssets {
  constructor(files) {
    this.files = new Map(Object.entries(files));
    this.requested = [];
  }

  async fetch(request) {
    const { pathname } = new URL(request.url);
    this.requested.push(pathname);
    this.method = request.method;

    if (pathname === "/index.html") return this.#redirect("/");
    if (pathname.endsWith("/index.html")) return this.#redirect(pathname.slice(0, -"/index.html".length));
    if (pathname.endsWith(".html")) return this.#redirect(pathname.slice(0, -".html".length));

    const exact = this.#get(pathname);
    if (exact !== undefined) return this.#serve(exact);

    if (pathname.endsWith("/")) {
      const index = this.#get(pathname + "index.html");
      if (index !== undefined) return this.#serve(index);
    } else {
      const html = this.#get(pathname + ".html");
      if (html !== undefined) return this.#serve(html);
      if (pathname !== "/" && this.#get(pathname + "index.html") !== undefined) {
        return this.#redirect(pathname + "/");
      }
    }

    return this.#miss(pathname);
  }

  #get(key) {
    return this.files.get(key);
  }

  #serve(file, status = 200) {
    const body = typeof file === "string" ? file : file.body;
    const contentType = typeof file === "string" ? "text/plain" : file.type;
    return this.#response(body, { "Content-Type": contentType }, status);
  }

  #redirect(location) {
    return this.#response(null, { Location: location }, 308);
  }

  #miss(pathname) {
    const segments = pathname.split("/");
    for (let i = segments.length - 2; i >= 0; i--) {
      const dir = segments.slice(0, i + 1).join("/") + "/";
      const file = this.#get(dir + "404.html");
      if (file !== undefined) return this.#serve(file, 404);
    }
    const index = this.#get("/index.html");
    if (index !== undefined) return this.#serve(index);
    return this.#response("<!DOCTYPE html><html><body>Asset not found</body></html>", { "Content-Type": "text/html" }, 404);
  }

  #response(body, headers, status = 200) {
    const response = new Response(this.method === "HEAD" ? null : body, { status, headers });
    Object.defineProperty(response.headers, "set", {
      value() {
        throw new TypeError("Cannot mutate immutable headers");
      },
    });
    return response;
  }
}

function routingMap() {
  return {
    "/": ASSET("ROOT-SHELL\n"),
    "/index.html": ASSET("ROOT-SHELL\n"),
    "/app.html": ASSET("EDITOR-SHELL\n"),
    "/en/index.html": ASSET('<html lang="en">EN-LANDING</html>\n'),
    "/en/research/benchmarks/navier-plate/index.html": ASSET("PAPER\n"),
    "/en/blog/a-post/index.html": ASSET("POST\n"),
    "/404.html": ASSET('<meta name="robots" content="noindex">NOT-FOUND-EN\n'),
    "/en/404.html": ASSET('<meta name="robots" content="noindex">NOT-FOUND-EN\n'),
    "/es/404.html": ASSET('<meta name="robots" content="noindex">NOT-FOUND-ES\n'),
    "/assets/index-abc123.js": ASSET("console.log(1)\n", "text/javascript"),
    "/research-wasm/stabileo.js": ASSET("export default 1\n", "text/javascript"),
    "/research-wasm/builds/stabileo.wasm": ASSET("binary\n", "application/wasm"),
    "/robots.txt": ASSET("User-agent: *\n", "text/plain"),
  };
}

function languageMap() {
  return {
    "/": ASSET("ROOT-SHELL\n"),
    "/index.html": ASSET("ROOT-SHELL\n"),
    "/en/index.html": ASSET("EN-LANDING\n"),
    "/es/index.html": ASSET("ES-LANDING\n"),
    "/pt/index.html": ASSET("PT-LANDING\n"),
    "/en/paper/index.html": ASSET("EN-PAPER\n"),
    "/en/research/index.html": ASSET("EN-GALLERY\n"),
    "/es/research/index.html": ASSET("ES-GALLERY\n"),
    "/en/research/benchmarks/riks-crisfield/index.html": ASSET("EN-RIKS\n"),
    "/en/research/benchmarks/navier-plate/index.html": ASSET("EN-NAVIER\n"),
    "/es/research/benchmarks/navier-plate/index.html": ASSET("ES-NAVIER\n"),
    "/en/blog/a-post/index.html": ASSET("EN-POST\n"),
    "/de/blog/translated/index.html": ASSET("DE-TRANSLATED\n"),
    "/en/blog/translated/index.html": ASSET("EN-TRANSLATED\n"),
    "/assets/index-abc123.js": ASSET("console.log(1)\n", "text/javascript"),
  };
}

function run(map, path, noindex = false) {
  const worker = createWorker({ noindex });
  const env = { ASSETS: new FakeAssets(map) };
  return worker.fetch(new Request("https://app.test" + path), env);
}

test("root serves the shell with security and robots headers", async () => {
  const res = await run(routingMap(), "/");
  assert.equal(res.status, 200);
  assert.match(await res.text(), /ROOT-SHELL/);
  assert.equal(res.headers.get("X-Robots-Tag"), "index, follow");
  assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(res.headers.get("Referrer-Policy"), "strict-origin-when-cross-origin");
  assert.equal(
    res.headers.get("Permissions-Policy"),
    "camera=(), microphone=(), geolocation=(), payment=()"
  );
});

test("noindex worker sets noindex, nofollow", async () => {
  const res = await run(routingMap(), "/", true);
  assert.equal(res.headers.get("X-Robots-Tag"), "noindex, nofollow");
});

test("directory with index redirects without slash to slash", async () => {
  const map = routingMap();
  const res = await run(map, "/en");
  assert.equal(res.status, 301);
  assert.equal(res.headers.get("Location"), "/en/");
  assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff");

  const withSlash = await run(map, "/en/");
  assert.equal(withSlash.status, 200);
  assert.match(await withSlash.text(), /EN-LANDING/);
});

test("directory without slash redirects to slash", async () => {
  const res = await run(routingMap(), "/en/research/benchmarks/navier-plate");
  assert.equal(res.status, 301);
  assert.equal(res.headers.get("Location"), "/en/research/benchmarks/navier-plate/");
});

test("app and demo shells serve app.html with no-cache", async () => {
  const map = routingMap();
  for (const path of ["/app", "/app/", "/app/basic", "/app/pro/", "/demo", "/demo/"]) {
    const res = await run(map, path);
    assert.equal(res.status, 200, path);
    assert.match(await res.text(), /EDITOR-SHELL/);
    assert.equal(res.headers.get("Cache-Control"), "no-cache");
  }
});

test("unprefixed legacy pages serve index.html with no-cache", async () => {
  const map = routingMap();
  for (const path of ["/blog/a-post", "/blog/a-post/"]) {
    const res = await run(map, path);
    assert.equal(res.status, 200, path);
    assert.match(await res.text(), /ROOT-SHELL/);
    assert.equal(res.headers.get("Cache-Control"), "no-cache");
  }
});

test("assets are immutable, research wasm builds immutable, other wasm no-cache", async () => {
  const map = routingMap();
  const asset = await run(map, "/assets/index-abc123.js");
  assert.equal(asset.status, 200);
  assert.equal(asset.headers.get("Cache-Control"), "public, max-age=31536000, immutable");
  assert.equal(asset.headers.get("Content-Type"), "text/javascript");

  const build = await run(map, "/research-wasm/builds/stabileo.wasm");
  assert.equal(build.status, 200);
  assert.equal(build.headers.get("Cache-Control"), "public, max-age=31536000, immutable");

  const wasm = await run(map, "/research-wasm/stabileo.js");
  assert.equal(wasm.status, 200);
  assert.equal(wasm.headers.get("Cache-Control"), "no-cache");
});

test("static html gets no-cache", async () => {
  const map = routingMap();
  map["/google123.html"] = ASSET("google\n", "text/plain");
  const res = await run(map, "/google123.html");
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Cache-Control"), "no-cache");
});

test("robots.txt is served without cache directive", async () => {
  const res = await run(routingMap(), "/robots.txt");
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Cache-Control"), null);
});

test("missing assets are plain text 404, never HTML", async () => {
  const res = await run(routingMap(), "/assets/missing.js");
  assert.equal(res.status, 404);
  assert.match(res.headers.get("Content-Type"), /^text\/plain/);
  assert.equal(await res.text(), "Not found\n");
  assert.equal(res.headers.get("X-Robots-Tag"), "noindex, nofollow");
});

test("404 pages answer 404 with the localized page body and noindex headers", async () => {
  const map = routingMap();
  for (const [path, marker] of [
    ["/404.html", "NOT-FOUND-EN"],
    ["/en/404.html", "NOT-FOUND-EN"],
    ["/es/404.html", "NOT-FOUND-ES"],
  ]) {
    const res = await run(map, path);
    assert.equal(res.status, 404, path);
    assert.match(await res.text(), new RegExp(marker));
    assert.equal(res.headers.get("X-Robots-Tag"), "noindex, nofollow");
    assert.equal(res.headers.get("Cache-Control"), "no-cache");
    assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff");
  }
});

test("missing pages fall back to first-segment or root 404 page", async () => {
  const map = routingMap();
  for (const [path, marker] of [
    ["/en/research/nonexistent-paper/", "NOT-FOUND-EN"],
    ["/en/research/nonexistent-paper", "NOT-FOUND-EN"],
    ["/es/no-existe/", "NOT-FOUND-ES"],
    ["/no-such-page", "NOT-FOUND-EN"],
    ["/blog/no-such-post/", "NOT-FOUND-EN"],
    ["/application", "NOT-FOUND-EN"],
  ]) {
    const res = await run(map, path);
    assert.equal(res.status, 404, path);
    assert.match(await res.text(), new RegExp(marker), path);
    assert.equal(res.headers.get("X-Robots-Tag"), "noindex, nofollow");
    assert.equal(res.headers.get("Cache-Control"), "no-cache");
  }
});

test("missing localized pages are not redirected when English page is missing", async () => {
  const map = routingMap();
  const res = await run(map, "/de/no-such-page/");
  assert.notEqual(res.status, 301);
  assert.equal(res.status, 404);
});

test("root 404 page is used when the first-segment page is missing", async () => {
  const map = routingMap();
  map["/404.html"] = ASSET("NOT-FOUND-ROOT\n");
  for (const path of ["/no-such-page", "/xx/no-such-page"]) {
    const res = await run(map, path);
    assert.equal(res.status, 404, path);
    assert.match(await res.text(), /NOT-FOUND-ROOT/);
  }
});

test("no api handling: /api/health is served by the site, not proxied", async () => {
  const res = await run(routingMap(), "/api/health");
  assert.equal(res.status, 404);
});

test("language twins redirect to English when the localized page is missing", async () => {
  const map = languageMap();
  for (const [path, location] of [
    ["/de/paper/", "/en/paper/"],
    ["/de/paper", "/en/paper/"],
    ["/es/paper/", "/en/paper/"],
    ["/tr/research/", "/en/research/"],
    ["/fr/research", "/en/research/"],
    ["/es/research/benchmarks/riks-crisfield/", "/en/research/benchmarks/riks-crisfield/"],
    ["/pt/research/benchmarks/navier-plate/", "/en/research/benchmarks/navier-plate/"],
    ["/de/blog/a-post/", "/en/blog/a-post/"],
    ["/de/", "/en/"],
    ["/fr/", "/en/"],
    ["/fr", "/en/"],
    ["/tr/", "/en/"],
  ]) {
    const res = await run(map, path);
    assert.equal(res.status, 301, path);
    assert.equal(res.headers.get("Location"), location, path);
    assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff");
  }
});

test("existing localized pages and directories still serve their content", async () => {
  const map = languageMap();
  for (const [path, marker] of [
    ["/es/research/", "ES-GALLERY"],
    ["/es/research/benchmarks/navier-plate/", "ES-NAVIER"],
    ["/de/blog/translated/", "DE-TRANSLATED"],
    ["/es/", "ES-LANDING"],
    ["/pt/", "PT-LANDING"],
    ["/en/research/benchmarks/riks-crisfield/", "EN-RIKS"],
  ]) {
    const res = await run(map, path);
    assert.equal(res.status, 200, path);
    assert.match(await res.text(), new RegExp(marker));
  }
});

test("directory redirects apply to existing localized pages without slash", async () => {
  const map = languageMap();
  const res = await run(map, "/es/research/benchmarks/navier-plate");
  assert.equal(res.status, 301);
  assert.equal(res.headers.get("Location"), "/es/research/benchmarks/navier-plate/");

  const root = await run(map, "/es");
  assert.equal(root.status, 301);
  assert.equal(root.headers.get("Location"), "/es/");
});

test("static assets are still served in language redirects", async () => {
  const res = await run(languageMap(), "/assets/index-abc123.js");
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Cache-Control"), "public, max-age=31536000, immutable");
});

test("ASSETS response headers are immutable and copied before mutation", async () => {
  const env = { ASSETS: new FakeAssets({ "/robots.txt": ASSET("User-agent: *\n", "text/plain") }) };
  const res = await env.ASSETS.fetch(new Request("https://app.test/robots.txt"));
  assert.throws(() => res.headers.set("X-Test", "1"), TypeError);
  const copy = new Response(res.body, res);
  copy.headers.set("X-Test", "1");
  assert.equal(copy.headers.get("X-Test"), "1");
});

test("/en/blog/ is served from en/blog/index.html", async () => {
  const map = routingMap();
  map["/en/blog/index.html"] = ASSET("EN-BLOG-INDEX\n");
  const res = await run(map, "/en/blog/");
  assert.equal(res.status, 200);
  assert.match(await res.text(), /EN-BLOG-INDEX/);
});

test("/app is served from app.html", async () => {
  const res = await run(routingMap(), "/app");
  assert.equal(res.status, 200);
  assert.match(await res.text(), /EDITOR-SHELL/);
});

test("missing /assets/x.js in a site without 404.html stays 404 text/plain", async () => {
  const map = {
    "/": ASSET("ROOT-SHELL\n"),
    "/index.html": ASSET("ROOT-SHELL\n"),
    "/app.html": ASSET("EDITOR-SHELL\n"),
    "/assets/index-abc123.js": ASSET("console.log(1)\n", "text/javascript"),
  };
  const res = await run(map, "/assets/x.js");
  assert.equal(res.status, 404);
  assert.match(res.headers.get("Content-Type"), /^text\/plain/);
  assert.equal(await res.text(), "Not found\n");
});

test("HEAD requests see the same existence checks as GET", async () => {
  const worker = createWorker({ noindex: false });
  const env = { ASSETS: new FakeAssets({
    "/index.html": { body: "<html>root</html>", type: "text/html" },
    "/404.html": { body: "<html>404</html>", type: "text/html" },
    "/en/index.html": { body: "<html>en</html>", type: "text/html" },
    "/en/blog/index.html": { body: "<html>blog</html>", type: "text/html" },
  }) };
  const res = await worker.fetch(new Request("https://stabileo.test/en/blog", { method: "HEAD" }), env);
  assert.equal(res.status, 301);
  assert.equal(res.headers.get("Location"), "/en/blog/");
});
