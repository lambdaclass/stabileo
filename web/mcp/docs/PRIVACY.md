# Privacy (proposal for review)

Status: draft for Stabileo SAS to review before publication. It describes the software as built in 0.3.0-beta.1.

## What the server does with your data

Stabileo MCP Local runs on your computer. It keeps the models of a session in memory and writes files only to the folder you chose (`STABILEO_MCP_DIR`, by default `Stabileo MCP` in Documents), and only when a tool is asked to write one.

- It makes no network connection. It does not send models, results, usage, errors or identifiers to Stabileo or to anyone. This was checked by running it with all networking denied by the operating system.
- It has no account, no login and no telemetry.
- It writes no log file. What it prints goes to the assistant's standard error, which the assistant may keep in its own logs.
- When the session ends, the models in memory are gone. Files written to the folder stay until you delete them.

## What your AI assistant receives

The assistant you use (Claude, ChatGPT, Codex, Cursor or another) sends your messages to its provider under that provider's terms, not Stabileo's. Through Stabileo's tools, the assistant also sees:

- what you or it put into the model: geometry, sections, materials, supports, loads, names;
- the results the tools return: summaries, the member and node results asked for, verification statuses, file names in the folder;
- the version of the server and of the engine, and fingerprints (SHA-256) of the model and the engine binary.

It does not see files in the folder unless a tool reads one at its request, and it never sees files outside the folder.

## The link to Stabileo

`open_in_stabileo` writes the whole model into a link, after the `#`. Browsers do not send that part of a link to the server, so opening it does not upload the model to Stabileo; the app reads it in your browser. Anyone you give the link to can read the model. The link is made only when the tool is called.

## Reports and bundles

PDF reports and reproducibility bundles contain the model and its results, and are written only to the folder. They include no personal data unless you put it in (a project title or an author name in a report).

## Contact

[To be completed by Stabileo SAS: contact address for privacy questions.]
