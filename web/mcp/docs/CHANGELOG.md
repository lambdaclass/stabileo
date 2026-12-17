# Changelog

## 0.3.0-beta.1 (candidate, not published)

First candidate of Stabileo MCP Local, rebuilt on main from the `local/mcp` prototype (0.2.0).

Results and trust
- Every result carries its own verification: certified, not_certified, pending or not_computed, with the reason. Nothing is reported as certified without the engine's proof for that result.
- Member and node results, buckling, P-Delta and verify_result take the load case or combination by name, and refuse when the model has several and none is named. A load type two cases share is refused as ambiguous.
- Buckling and P-Delta run under one named case or combination through the PRO Advanced tab's own path, never all cases at factor 1.
- verify_result compares at full precision, judges a value near zero against the size of its kind of quantity in the same result, names the result it compared and its verification.
- Answers carry six significant figures (they carried three decimals).
- Self-weight: the answer names the dead-load cases it goes into and warns when there are several or none.
- Modal leaves the model's mass source as it was.
- Reproducibility bundles (format 2) carry units, settings, cases, combinations, verification and a digest of the whole bundle; replay checks the digest and the model fingerprint before restoring anything. The model fingerprint covers what the analysis reads.

Models
- create_model takes any catalogue section and checks every reference first.
- generate_structure: the 13 generators of PRO's Generators panel.
- edit_model: partial edits through the app's own store, rolled back whole on any error.
- get_model reads a model a page at a time and gives sections' table and solved properties.

Files and security
- stdio only; every file in one folder, no replacement unless asked, size limits.
- The viewer escapes model text.

Packaging
- One npm package with no runtime dependencies, a Claude Desktop extension (.mcpb, manifest 0.3), third-party notices of every bundled package, checksums, `--doctor`, `--version`, `--catalog`.

Removed from the prototype (kept on `local/mcp`): HTTP transport, live view, WebMCP, SAF, STAAD and DXF import, OpenSees export, Python client, shed and footbridge generators of the AI chain, review_model (senior review).
