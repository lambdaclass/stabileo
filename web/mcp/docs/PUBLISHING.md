# Publishing guide

Nothing here has been run against a registry: npm, the MCP Registry and the Claude directory need decisions and accounts first (end of this page).

## 1. Build the candidates

From `web/`, on the commit to publish, with the engine built for that commit (`npm run wasm`):

```bash
npm run mcp:build      # server bundle, viewer, tool list, bundled-package record
npm run mcp:package    # mcp/dist/package/, stabileo-mcp-<v>.mcpb, notices, checksums.json
(cd mcp/dist/package && npm pack --pack-destination ..)
```

## 2. Check them

```bash
npx vitest run --maxWorkers=4 src/lib/mcp/__tests__/      # 59 tests, about a minute
node mcp/dist/package/server.js --doctor
node mcp/smoke.mjs node mcp/dist/package/server.js
npx @anthropic-ai/mcpb@2.1.2 validate <unzipped .mcpb folder>
```

Then a clean install in an empty folder (`npm install <the .tgz>`) and `--doctor` + `smoke.mjs` there, on each Node version and platform claimed in [COMPATIBILITY.md](COMPATIBILITY.md). Scan the package for secrets and local paths:

```bash
grep -rEo "sk-ant-|AKIA[0-9A-Z]{16}|ghp_|PRIVATE KEY|/Users/|VITE_" mcp/dist/package | head
```

Expect no output. `checksums.json` records the SHA-256 of the .mcpb, of `server.js` and of the engine binary: compare the engine's with `--version`.

## 3. Versions

Set `SERVER_VERSION` in `web/src/lib/mcp/tool.ts` (the only place: the package, the manifest and the catalogue read it), regenerate `docs/TOOLS.md` (`node mcp/dist/package/server.js --catalog > mcp/docs/TOOLS.md`) and add the entry to [CHANGELOG.md](CHANGELOG.md). See [VERSIONING.md](VERSIONING.md).

## 4. npm

Requires the `@stabileo` scope on npm (not registered at the time of writing). Publish from CI with provenance, so the package is tied to the commit and workflow that built it:

```bash
npm publish mcp/dist/stabileo-mcp-<v>.tgz --access public --provenance --tag beta
```

Betas go out under the `beta` tag so `npx @stabileo/mcp` does not pick them until promoted (`npm dist-tag add @stabileo/mcp@<v> latest`).

## 5. Claude Desktop extension

Attach the `.mcpb` to the GitHub release of the same tag, with `checksums.json`. Submission to Anthropic's directory follows their review process; the manifest needs a privacy policy URL by then (`privacy_policies` in manifest 0.3).

## 6. MCP Registry

A `server.json` draft for when the package is on npm:

```json
{
  "$schema": "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
  "name": "io.github.lambdaclass/stabileo",
  "title": "Stabileo MCP Local",
  "description": "Structural analysis of 3D frames and trusses with Stabileo's open-source engine, on your machine.",
  "websiteUrl": "https://stabileo.com",
  "repository": { "url": "https://github.com/lambdaclass/stabileo", "source": "github", "subfolder": "web/mcp" },
  "version": "<v>",
  "packages": [{ "registryType": "npm", "registryBaseUrl": "https://registry.npmjs.org", "identifier": "@stabileo/mcp", "version": "<v>", "transport": { "type": "stdio" } }]
}
```

No `remotes` entry until a remote server exists. The registry verifies the npm package against `mcpName` in its package.json: add `"mcpName": "io.github.lambdaclass/stabileo"` to the generated package.json at that point.

## Decisions before the first publication

- Register the `@stabileo` npm organisation and decide who holds publish rights.
- Decide the registry namespace (`io.github.lambdaclass/…` needs the lambdaclass GitHub organisation; `com.stabileo/…` needs DNS verification of stabileo.com).
- Publish the privacy policy at a URL ([PRIVACY.md](PRIVACY.md) is the draft) and name the contact addresses.
- Approve the AGPL-3.0 for the package (the app's licence) and the bundled notices.
- Decide whether `stabileo.com/mcp` goes up with the release ([LANDING.md](LANDING.md)).
