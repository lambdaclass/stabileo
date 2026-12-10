const LANG_PATH = /^\/(?:es|pt|de|fr|tr|hu|it|zh|nl|ru|id|ja|vi|ko|pl)(\/[^.]*[^./])?\/?$/;
const NOT_FOUND_PAGE = /^\/(?:[a-z]{2}\/)?404\.html$/;
const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
};

export function createWorker({ noindex }) {
  const robotsTag = noindex ? "noindex, nofollow" : "index, follow";

  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      const path = url.pathname;
      const segments = path.split("/");

      const fetchAsset = (pathname, options = {}) =>
        env.ASSETS.fetch(
          new Request(new URL(pathname, url), {
            method: options.method || request.method,
            headers: request.headers,
            redirect: options.redirect,
          })
        );

      const decorate = (res, extra = {}, robots = robotsTag) => {
        const out = new Response(res.body, res);
        for (const [key, value] of Object.entries(SECURITY_HEADERS)) out.headers.set(key, value);
        out.headers.set("X-Robots-Tag", robots);
        for (const [key, value] of Object.entries(extra)) out.headers.set(key, value);
        return out;
      };

      const isHtml = (res) => (res.headers.get("Content-Type") || "").includes("text/html");
      const isAssetPath = (p) => p.startsWith("/assets/") || p.startsWith("/research-wasm/builds/");
      const slash = (p) => (p.endsWith("/") ? p : p + "/");
      let shellBody = null;
      const shell = async () => {
        if (shellBody === null) {
          const res = await fetchAsset("/", { method: "GET" });
          shellBody = await res.text();
        }
        return shellBody;
      };
      const hasIndex = async (dir) => {
        const res = await fetchAsset(dir, { method: "GET", redirect: "manual" });
        if (res.status !== 200) return false;
        if (!isHtml(res)) return true;
        return (await res.text()) !== (await shell());
      };

      const notFound = async () => {
        const first = segments[1] || "";
        let res = first ? await fetchAsset("/" + first + "/404") : null;
        if (!res || res.status !== 200) res = await fetchAsset("/404");
        const headers = { "Cache-Control": "no-cache" };
        if (res.status === 200) headers["Content-Type"] = res.headers.get("Content-Type");
        else headers["Content-Type"] = "text/plain; charset=utf-8";
        const body = res.status === 200 ? await res.text() : "Not found\n";
        return decorate(new Response(body, { status: 404, headers }), {}, "noindex, nofollow");
      };

      if (!path.endsWith("/") && !path.includes(".")) {
        if (await hasIndex(slash(path))) {
          return decorate(new Response(null, { status: 301 }), { Location: slash(path) });
        }
      }

      if (NOT_FOUND_PAGE.test(path)) return notFound();

      const twin = path.match(LANG_PATH);
      if (twin) {
        const target = "/en" + (twin[1] || "");
        const local = await hasIndex(slash(path));
        if (!local) {
          if (await hasIndex(slash(target))) {
            return decorate(new Response(null, { status: 301 }), { Location: slash(target) });
          }
        }
      }

      if (path.includes(".")) {
        const target = path.endsWith(".html") ? path.slice(0, -".html".length) : path;
        const res = await fetchAsset(target);
        const miss =
          res.status === 404 ||
          (res.status === 200 && isHtml(res) && isAssetPath(path));
        if (miss) {
          if (isAssetPath(path)) {
            return decorate(
              new Response("Not found\n", {
                status: 404,
                headers: { "Content-Type": "text/plain; charset=utf-8" },
              }),
              {},
              "noindex, nofollow"
            );
          }
          return notFound();
        }
        const extra = {};
        if (isAssetPath(path)) {
          extra["Cache-Control"] = "public, max-age=31536000, immutable";
        } else if (path.startsWith("/research-wasm/") || path.endsWith(".html")) {
          extra["Cache-Control"] = "no-cache";
        }
        return decorate(res, extra);
      }

      if (path === "/app" || path === "/demo" || path.startsWith("/app/") || path === "/demo/") {
        let res = await fetchAsset("/app");
        if (res.status === 404) res = await fetchAsset("/");
        return decorate(res, { "Cache-Control": "no-cache" });
      }

      if (await hasIndex("/en" + slash(path))) {
        const res = await fetchAsset("/");
        return decorate(res, { "Cache-Control": "no-cache" });
      }

      let res = await fetchAsset(path);
      if (res.status === 404) {
        if (await hasIndex(slash(path))) res = await fetchAsset(slash(path));
        else return notFound();
      }
      return decorate(res, { "Cache-Control": "no-cache" });
    },
  };
}

export default createWorker({ noindex: false });
