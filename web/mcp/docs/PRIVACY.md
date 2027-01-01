# Privacy of Stabileo MCP Local 0.4.0-beta.8

<!-- until-published -->
> Draft for Stabileo SAS to review before publication.
<!-- /until-published -->

## What the server does with your data

Stabileo MCP Local runs on your computer. It makes no network connection: it does not send models, results, usage, errors or identifiers to Stabileo or to anyone. This was checked by running it with all networking denied by the operating system. It has no account, no login and no telemetry. It writes no log file: what it prints goes to the assistant's standard error, which the assistant may keep in its own logs.

It keeps data in two places on your computer.

### The folder you chose

`STABILEO_MCP_DIR`, by default `Stabileo MCP` in Documents. Files are written there only when a tool is asked to write one (a model, a report, a reproducibility bundle), or, after a failure, when a session cannot be put back with certainty and its models are saved in a `recovered-<date>` subfolder for you to open. These files stay until you delete them.

### The session's state folder (since 0.3.0-beta.4)

So that a calculation can be cancelled or stopped without losing the session, the supervisor keeps the session's state on disk while the session lasts:

- **Where:** a folder named `stabileo-mcp-state-<random>` in the system's temporary folder (`/tmp` or `/var/folders/…` on macOS and Linux, `%TEMP%` on Windows), readable only by your user.
- **What:** the models of the session as you built them (geometry, sections, materials, supports, loads, names), their undo history and settings, the request id of the last finished call and the names of the files it wrote, and records of temporary files being written. No results, no messages of the conversation, nothing about you.
- **How long:** until the session ends. When the assistant closes the connection, or the server is stopped normally, the server deletes its own folder, once its engine process has ended and only if the folder is still the very one it made (the same folder, not a link, with the owner record it wrote). Otherwise it leaves the folder as it is and its log says where.
- **What can stay on disk:** if the server is killed or crashes (for instance with the assistant), or its engine process cannot be confirmed to have ended, the folder stays in the system's temporary folder with the models of that session, readable only by your user, until you delete it or the operating system clears its temporary folder (when, depends on the system and its settings). No later session looks at it, uses it or deletes it: Stabileo MCP Local never deletes a folder it did not make in that same session.
- **Recovery:** if the engine process stops in the middle of a call, a new one reads this folder to give you back the session as it was confirmed. This works only while the server runs. Closing the assistant, restarting, updating or uninstalling the extension, or a crash of the whole server ends the session: its models are not given back in the next one. Export each model you want to keep (`.ded`) or a reproducibility bundle before any of those.
- **Removal by hand:** only for a folder left behind. Quit the assistant first and delete only the folder the server's log names (`state folder …`); never every folder that starts with the same name, which may belong to a session still open or to another program.

0.3.0-beta.3 (without the supervisor) keeps the session in memory only; when the session ends, its models are gone.

## The remote server

Everything above is about the server on your computer. A remote server ([REMOTE.md](REMOTE.md)) runs on a computer of whoever hosts it, and that host can read what it keeps: the models of each session, their undo history and the files made, from the first tool call until 24 hours after the last use (or as the host sets). Its log has no model data, file names or addresses. Whoever has the link of a file can download it while the session lasts. No public remote server exists yet; one run by Stabileo SAS needs its own privacy notice first.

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

contact@stabileo.com. The terms and the privacy policy of the web app are at https://stabileo.com/privacy; they do not cover what your assistant's provider does.
