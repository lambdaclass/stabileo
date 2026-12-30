# stabileo

Stabileo is free, open-source structural analysis in the browser, plus the SaaS around it. The Rust
solver (`engine/`) is compiled to WASM and runs on the user's own computer inside the web app
(`web/`, Svelte). `backend/` is an Elixir/Phoenix umbrella: accounts and Google sign-in, the staff
admin site, projects, assignments and exams, the paid AI assistant (OpenRouter upstream, a usage
ledger, Stripe payments), insights and marketing. `ai-backend/` is a legacy Rust/Axum AI service
being folded into `backend/`. `connect/` is a Windows program with a Revit add-in and a Tekla bridge
that link the web app with structural programs on the user's computer. `infra/` and
`.github/workflows/` deploy it.

The repository is public: anyone can read the code and open a PR from a fork.

Attacker-controlled: every HTTP request to the backend and the AI service (body, headers, cookies,
uploaded files and images, project and model data), OAuth callbacks, Stripe webhooks until their
signature is checked, prompts and model files sent to the AI assistant and the model's answers, any
web page open in the same browser (for Connect), and PRs and issues from outside contributors.

What the system must guarantee:
- Every account, project, assignment and exam route checks that the caller owns the object or has
  the role it needs; one user never reads or changes another's data. Admin routes need an admin
  from the allowed list, and admin actions are audited.
- Sessions, JWTs and OAuth: state and redirect targets are checked, tokens are not logged or put
  in URLs, and sign-in stays off while `user_login_enabled` is off.
- AI: a request is charged in the ledger exactly once, never runs past the user's balance, and the
  markup is applied as configured. Stripe webhooks are verified before they credit anything, and a
  replayed webhook credits nothing. The OpenRouter key and other secrets never reach the browser,
  logs or error bodies, and confidential logs stay confidential.
- No SQL built from strings, no path traversal in uploads or exports, no SSRF from user-supplied
  URLs, and no user data rendered as HTML without escaping.
- Connect listens only on 127.0.0.1, refuses any Origin outside its allow list, requires a paired
  token before it acts, stores only token hashes, stops pairing after five wrong codes, and lets a
  provider in only with the per-user `provider.key`. It never applies changes a paired browser did
  not send.
- Workflows: secrets are never exposed to code from fork PRs (no `pull_request_target` or
  `workflow_run` that checks out PR code with secrets), third-party actions stay pinned, and
  deploy, backup and rollback jobs keep their environments and permissions.
- The engine's results are deterministic and the WASM build stays bit-identical across browsers;
  a change that silently alters results is a safety bug, not only a correctness one.
