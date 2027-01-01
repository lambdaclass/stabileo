# Publishing guide

One version goes out through four places, always the same files:

| Where | What | Who lets it out |
|---|---|---|
| [npm](https://www.npmjs.com/package/@stabileo/mcp) | `@stabileo/mcp`, for Claude Code, Codex, Cursor, VS Code and Gemini CLI | A maintainer approves the staged version with 2FA |
| [GitHub releases](https://github.com/lambdaclass/stabileo/releases?q=mcp) | `stabileo-mcp-<v>.mcpb` for Claude Desktop, the `.tgz`, `SHA256SUMS`, `server.json`, `BUILD.json` | A maintainer publishes the draft |
| [MCP Registry](https://registry.modelcontextprotocol.io) | The entry `com.stabileo/mcp`, which points at the two above | A maintainer approves the `mcp-registry` environment |
| [stabileo.com/mcp](https://stabileo.com/mcp) | The page: examples, installation, limits | The deployment of the site |

Two workflows do the work, both started by hand from `main` and both with `dry_run` on unless told otherwise: **MCP Release** (`.github/workflows/mcp-release.yml`) and **MCP Registry** (`.github/workflows/mcp-registry.yml`). Neither keeps an npm token.

## Set up, once

### GitHub

**Settings › Environments**: create `npm` and `mcp-registry`. In each, set *Deployment branches and tags* to `main` only and add the maintainers under *Required reviewers*. Create them before the first run: an environment that a workflow makes on its own has no protection.

The registry's key and the proof on the domain: `infra/mcp-registry/README.md`.

### npm: the first publication

npm lets a workflow publish without a token (Trusted Publishing) only for a package that exists. `npm stage publish` closes the circle: staging the first version of a name creates it, with a public placeholder `0.0.0-stage`, and nothing else becomes public. That placeholder takes the tag `latest` and has nothing to run: until a version is approved under `latest`, `npx -y @stabileo/mcp` ends with "could not determine executable to run".

On a maintainer's computer, with npm 11.15 or later and 2FA on the account:

```bash
npm login
node web/mcp/release.mjs reserve /tmp/stabileo-mcp-name        # a package with the name and no code
npm stage publish /tmp/stabileo-mcp-name --access public --tag reserved
npm stage list @stabileo/mcp                                    # copy the id
npm stage reject <id>                                           # the name stays, the version does not go out
npm trust github @stabileo/mcp --repo lambdaclass/stabileo --file mcp-release.yml --env npm --allow-stage-publish
```

Then, on the package's page, **Settings › Publishing access**: *Require two-factor authentication and disallow tokens*. From here on the only way in is this workflow plus a person's second factor.

npm drops a trusted publisher that has not published within two days: run `npm trust` the day the first version goes out. If npm refuses to stage a name that does not exist, replace the second command with `npm publish /tmp/stabileo-mcp-name --access public --tag reserved`, which asks for the second factor and leaves an empty `0.0.1-reserved.0` in public.

## Release a version

1. **Prepare**, in a pull request:

   ```bash
   node web/mcp/release.mjs prepare 0.4.0-beta.9 2027-01-15
   make wasm && cd web && npm run mcp:build && npm run mcp:package
   node mcp/dist/package/server.js --catalog > mcp/docs/TOOLS.md
   ```

   `prepare` writes the version in the server and in every document that names it, dates the changelog entry and removes the notices of an unpublished package. That entry is the first of `CHANGELOG.md`: after a release, write the next one above it as `## <version> (not published)`. Review the diff and merge.
2. **Rehearse**: Actions › MCP Release, from `main`, with the version. It refuses a version, a document, a changelog, a tag or a commit that do not match, and any version while another one with a release date is not on npm. It builds the candidates twice on different machines without caches, stops unless both give the same bytes, installs them on Linux, Windows and macOS with Node 20, 22 and 24, and shows what npm would receive.
3. **Release**: the same with `dry_run` off. It attests the files, waits for your approval of the `npm` environment, stages the version on npm and drafts the GitHub release.
4. **Approve**: `npm stage list @stabileo/mcp`, then `npm stage download <id>` if you want to compare it with `SHA256SUMS`, and `npm stage approve <id>` with your second factor. The same can be done on npmjs.com.
5. **Publish the draft** on GitHub.
6. **Check as a user**, on a computer without the repository:

   ```bash
   npx -y @stabileo/mcp@0.4.0-beta.9 --doctor
   npm view @stabileo/mcp dist-tags
   gh attestation verify stabileo-mcp-0.4.0-beta.9.mcpb --repo lambdaclass/stabileo
   ```

   And open the downloaded `.mcpb` in Claude Desktop.
7. **Update the page**: `MCP_VERSION` in `web/src/lib/mcp-install.ts` gives its download button the file of this release. The install workflow stops when the numbers its examples quote are no longer the ones the server answers; `node web/mcp/demos/landing.mjs <folder>` draws their pictures again.
8. **Announce it to the registry**: Actions › MCP Registry, with the version, first with `dry_run` on.

Steps 4 and 5 make the version public. Until then, `npm stage reject <id>` and deleting the draft undo everything but the attestations, which stay in a public log. A rejected version leaves `latest` where it was and its number can be staged again. To release another one instead, write `(rejected, not published)` in its changelog entry.

The tag is fixed when the version is staged: `latest` while there is no stable version, `beta` for the pre-releases after it, and `release-<major>.<minor>` for a version older than one already out, so that neither tag moves back (`release.mjs` decides). Every installation command relies on `latest`. A first version staged by hand under `beta` leaves it on the empty placeholder: reject it and stage it again.

## If a version is wrong

It cannot be replaced: numbers are never reused, on npm or in the registry.

1. `npm deprecate @stabileo/mcp@<v> "<reason>; use <other version>"`, and `npm dist-tag add @stabileo/mcp@<last good> latest`. When the first version is the wrong one, the last good is the placeholder: `npm dist-tag add @stabileo/mcp@0.0.0-stage latest` makes the command without a version stop with an error instead of starting it.
2. Mark the entry as deprecated in the registry (`infra/mcp-registry/README.md`).
3. Edit the notes of the GitHub release, on top. Delete its `.mcpb` only if opening it can do harm.
4. If a result was wrong, `docs/SAFETY_ADVISORIES.md` applies.

## Build the candidates by hand

From `web/`, on a clean checkout, with the engine built for that commit:

```bash
npm run mcp:build
npm run mcp:package
(cd mcp/dist/package && npm pack --pack-destination ..)
EXPECT_COMMIT=$(git rev-parse HEAD) npm run mcp:stage
node mcp/verify.mjs mcp/dist/candidates
```

`mcp:stage` refuses a checkout with uncommitted changes, a commit other than the build's or `EXPECT_COMMIT`, and an engine built at another commit whose sources differ. It ends only when `verify.mjs` approves the folder.

`verify.mjs` approves a folder only when `BUILD.json`, `SHA256SUMS`, `checksums.json`, both files, their `package.json`, the extension manifest and `server.json` agree on one version and one full commit, both formats carry the same files byte for byte, and the engine carries the commit it was built at. Checksums written in the folder say that the files are the ones it describes, not who made them: for that, `EXPECT_COMMIT`, `EXPECT_TGZ_SHA256` and `EXPECT_MCPB_SHA256` take the values of the CI run, and a published file has its attestation. `--diagnose` lists every finding of any folder and never approves.

The same commit gives the same bytes on the same kind of machine. A build on macOS differs from one on Linux because the engine records the paths of its toolchain: `engine-evidence.sh` compares two engines with those paths mapped to fixed names.

## The Claude directory

Anthropic's directory stopped taking `.mcpb` files. It lists remote servers and plugins. A plugin can start `npx -y @stabileo/mcp@<v>` in Claude Code and Cowork, not in the chat of Claude Desktop, and has to live in a repository of fewer than 10,000 files and 256 MB, which this one exceeds. `npm run mcp:package` writes it to `mcp/dist/plugin/`, ready to be the whole content of a repository of its own (`lambdaclass/stabileo-claude-plugin`) once the version is on npm. Check it with `claude plugin validate --profile directory mcp/dist/plugin`; anyone can install it from that repository, and [Submit to the directory](https://code.claude.com/docs/en/plugins/publish#submit-to-anthropics-directory) says how to propose it to everyone.
