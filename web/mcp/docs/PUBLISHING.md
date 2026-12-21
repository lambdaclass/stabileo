# Publishing guide

Nothing here has been run against a registry: npm, the MCP Registry and the Claude directory need decisions and accounts first (end of this page).

## 1. Build the candidates

From `web/`, on a clean checkout of the commit to publish, with the engine built for that commit (`npm run wasm`, or `make wasm`):

```bash
npm run mcp:build      # server bundle, viewer, tool list, bundled-package record, and the commit it ran on (mcp/dist/source.json)
npm run mcp:package    # mcp/dist/package/, stabileo-mcp-<v>.mcpb, notices, checksums.json
(cd mcp/dist/package && npm pack --pack-destination ..)
EXPECT_COMMIT=$(git rev-parse HEAD) npm run mcp:stage   # mcp/dist/candidates/: both files, SHA256SUMS, BUILD.json, manifest, server.json, verify.mjs, smoke.mjs
```

`mcp:stage` refuses a checkout with uncommitted changes, a commit other than the build's or `EXPECT_COMMIT`, and an engine built at another commit whose sources differ; it ends only when `verify.mjs` approves the folder it made. The same version built at another commit is another build (the engine records its commit): a candidate is named by version and commit, never by version alone.

## 2. Check them

```bash
node mcp/verify.mjs mcp/dist/candidates           # or, outside the repository: node verify.mjs <folder>
EXPECT_COMMIT=<commit> EXPECT_TGZ_SHA256=<sha> EXPECT_MCPB_SHA256=<sha> node verify.mjs <folder>
node --test mcp/verify.test.mjs                   # the verifier refuses one mutation at a time
npx vitest run --maxWorkers=4 src/lib/mcp/__tests__/
node --test mcp/supervisor.test.mjs
```

`verify.mjs` approves a folder only when BUILD.json, SHA256SUMS, checksums.json, both files, their package.json, the extension manifest and server.json agree on one version and one full commit, both formats carry the same files byte for byte, and the engine binary carries the commit it was built at; the report says which references came from outside the folder (`anchored`). Checksums written in the folder say that the files are the ones the folder describes, not who made them: the commit and SHA-256 to expect come from the CI run that built them (its summary and outputs), or, after publication, from npm provenance and the release attestation (4b). `--diagnose` lists every finding of any folder, older ones included, and never approves.

Then a clean install in an empty folder (`npm install <the .tgz>`) and `--doctor` + `smoke.mjs` with the installed `stabileo-mcp`, and the unpacked .mcpb's `server/supervisor.mjs`, on each Node version and platform claimed in [COMPATIBILITY.md](COMPATIBILITY.md); the install matrix does exactly that. `verify.mjs` already refuses a text file with a local path; a broader scan:

```bash
grep -rEo "sk-ant-|AKIA[0-9A-Z]{16}|ghp_|PRIVATE KEY|/Users/|VITE_" mcp/dist/package | head
```

Expect no output (the guides' `/Users/you/` placeholder aside).

## 3. Versions

Set `SERVER_VERSION` in `web/src/lib/mcp/tool.ts` (the only place: the package, the manifest and the catalogue read it), regenerate `docs/TOOLS.md` (`node mcp/dist/package/server.js --catalog > mcp/docs/TOOLS.md`) and add the entry to [CHANGELOG.md](CHANGELOG.md). See [VERSIONING.md](VERSIONING.md).

## 4. npm

Requires the `@stabileo` scope on npm (not registered at the time of writing). Publish from CI with provenance, so the package is tied to the commit and workflow that built it:

```bash
npm publish mcp/dist/stabileo-mcp-<v>.tgz --access public --provenance --tag beta
```

Betas go out under the `beta` tag so `npx @stabileo/mcp` does not pick them until promoted (`npm dist-tag add @stabileo/mcp@<v> latest`).

## 4b. Signatures and provenance

- npm: publish from a GitHub Actions job with `id-token: write` and `npm publish --provenance`; npm records the workflow, commit and runner, and `npm audit signatures` checks it after install.
- .mcpb: sign it before attaching it to the release with `npx @anthropic-ai/mcpb@2.1.2 sign <file>.mcpb --cert <cert.pem> --key <key.pem>` (a code-signing certificate of Stabileo SAS; `mcpb verify` checks it), or, until there is one, attest it with GitHub's artifact attestations (`actions/attest-build-provenance`) so `gh attestation verify` ties the file to the commit.
- Checksums: `checksums.json` and a `SHA256SUMS` of both files go on the release; the engine's SHA-256 is printed by `--version` on any installed copy.

## 5. Claude Desktop extension

Attach the `.mcpb` to the GitHub release of the same tag, with `checksums.json`. Submission to Anthropic's directory follows their review process; the manifest needs a privacy policy URL by then (`privacy_policies` in manifest 0.3).

## 6. MCP Registry

A `server.json` draft for when the package is on npm:

```json
{
  "$schema": "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
  "name": "com.stabileo/mcp",
  "title": "Stabileo MCP Local",
  "description": "Structural analysis of 3D frames and trusses with Stabileo's open-source engine, on your machine.",
  "websiteUrl": "https://stabileo.com",
  "repository": { "url": "https://github.com/lambdaclass/stabileo", "source": "github", "subfolder": "web/mcp" },
  "version": "<v>",
  "packages": [{ "registryType": "npm", "registryBaseUrl": "https://registry.npmjs.org", "identifier": "@stabileo/mcp", "version": "<v>", "transport": { "type": "stdio" } }]
}
```

No `remotes` entry until a remote server exists. `npm run mcp:package` writes this file as `mcp/dist/server.json`, and the package's `mcpName` is already `com.stabileo/mcp`. The `com.stabileo` namespace is verified by DNS: a TXT record on stabileo.com with the public key the registry's publisher tool generates (`mcp-publisher login dns --domain stabileo.com`).

## Decisions before the first publication

- Register the `@stabileo` npm organisation and decide who holds publish rights.
- Confirm the registry namespace `com.stabileo/mcp` and add the DNS TXT record for it.
- Publish the privacy policy at a URL ([PRIVACY.md](PRIVACY.md) is the draft) and name the contact addresses.
- Approve the AGPL-3.0 for the package (the app's licence) and the bundled notices.
- Decide whether `stabileo.com/mcp` goes up with the release ([LANDING.md](LANDING.md)).
