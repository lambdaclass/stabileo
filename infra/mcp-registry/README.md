# The MCP Registry entry of Stabileo

The official [MCP Registry](https://registry.modelcontextprotocol.io) lists Stabileo's MCP server as `com.stabileo/mcp`. Whoever proves control of `stabileo.com` can publish under `com.stabileo/`. The proof is an Ed25519 key pair:

| Half | Where it lives | Who sees it |
|---|---|---|
| Public | `web/public/.well-known/mcp-registry-auth`, served at `https://stabileo.com/.well-known/mcp-registry-auth` | Everyone |
| Private | The `MCP_REGISTRY_KEY` secret of the `mcp-registry` environment on GitHub, and one copy in the password manager | The publishing job, after a person approves it |

The private half never goes in the repository, a chat, an issue, a command line or a log.

## How the public half reaches production

`web/public/` is copied to `web/dist/` by the build, dot folders included. `deploy.yml` stops the release when the built file is missing or differs (`proof.mjs build web/dist`). Caddy serves that exact path as `text/plain`, with no redirect and no cache (`infra/caddy/Caddyfile`, tested by `make test.infra.caddy`). The registry reads it with one `GET`: only a 200 counts, within 10 seconds and 4096 bytes.

## Create the key (once)

1. On GitHub, **Settings › Environments › New environment**, `mcp-registry`. Set *Deployment branches and tags* to `main` only and add yourself under *Required reviewers*. Do this before the secret exists: an environment that a workflow creates on its own has no protection.
2. In a checkout of the repository:

   ```bash
   node infra/mcp-registry/proof.mjs new
   ```

   It writes the private half to `~/.config/stabileo/mcp-registry.key`, readable only by your user, and the public half to `web/public/.well-known/mcp-registry-auth`. It prints the public half and the two paths. It refuses to write the private half inside a repository or over another key.
3. Store the private half without showing it, and save the same file in the password manager:

   ```bash
   gh secret set MCP_REGISTRY_KEY --repo lambdaclass/stabileo --env mcp-registry < ~/.config/stabileo/mcp-registry.key
   ```

4. Commit `web/public/.well-known/mcp-registry-auth` in a pull request and deploy it.
5. Check that production publishes the half of the key you hold, then delete the local file:

   ```bash
   MCP_PRIVATE_KEY_FILE=~/.config/stabileo/mcp-registry.key node infra/mcp-registry/proof.mjs check
   rm ~/.config/stabileo/mcp-registry.key
   ```

## Publish a version

The version has to be on npm already, and the GitHub release `mcp-v<version>` has to be public (`web/mcp/docs/PUBLISHING.md`). Then run **Actions › MCP Registry** from `main` with the version:

1. With `dry_run` on, it downloads the release and stops unless GitHub attests that `mcp-release.yml` built the three files, `server.json`, `SHA256SUMS` and both packages agree, npm serves the very `.tgz` of the release, and the registry's own validation passes.
2. With `dry_run` off, it does the same and waits for the approval of the `mcp-registry` environment. Then it checks the key against the published proof, signs in and publishes.

An entry cannot be edited: a mistake needs a new version. To withdraw one, sign in as above and run `mcp-publisher status --status deprecated com.stabileo/mcp <version>`.

## Rotate or revoke

- **Rotate:** `node infra/mcp-registry/proof.mjs new --rotate <new file>` adds the new public half beside the old one. Deploy, replace the secret, run the workflow with `dry_run` off for the next version, then delete the old line and deploy again. Adding a key does not revoke the previous one.
- **Leaked key:** delete its line and deploy at once, without waiting for the new one. Registry sessions already open last five minutes. Then review the versions listed under `com.stabileo/mcp`.

## Update the publisher

`mcp-registry.yml` pins the official `mcp-publisher` by version and SHA-256. To move to another, change both together, with the sum from `registry_<version>_checksums.txt` of its [release](https://github.com/modelcontextprotocol/registry/releases).
