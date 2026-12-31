import Config

config :stabileo_repo, ecto_repos: [StabileoRepo.Repo]

config :stabileo_repo, StabileoRepo.Repo,
  migration_primary_key: [type: :binary_id],
  migration_foreign_key: [type: :binary_id],
  migration_timestamps: [type: :utc_datetime]

config :stabileo_web,
  ecto_repos: [StabileoRepo.Repo],
  generators: [context_app: false]

config :stabileo_web, StabileoWeb.Endpoint,
  url: [host: "localhost"],
  adapter: Bandit.PhoenixAdapter,
  render_errors: [
    formats: [json: StabileoWeb.ErrorJSON],
    layout: false
  ],
  pubsub_server: Stabileo.PubSub

config :phoenix, :json_library, Jason

config :stabileo_auth, :after_sign_up, StabileoMarketing.SignUps
config :stabileo_auth, :admin_accounts, StabileoMarketing.AdminAccounts

config :stabileo_marketing, Oban,
  repo: StabileoRepo.Repo,
  queues: [ad_conversions: 1, ad_spend: 1, ai_payments: 1, ai_costs: 2, billing: 2],
  plugins: [
    {Oban.Plugins.Pruner, max_age: 7 * 24 * 3600},
    {Oban.Plugins.Lifeline, rescue_after: :timer.minutes(30)},
    {Oban.Plugins.Cron,
     crontab: [
       {"*/5 * * * *", StabileoAi.Workers.PendingPayments},
       {"*/5 * * * *", StabileoAi.Workers.StaleRequests},
       {"*/15 * * * *", StabileoBilling.Workers.ExpireCredits},
       {"7 * * * *", StabileoBilling.Workers.Reconcile},
       {"0 9 * * *", StabileoMarketing.Workers.MetaSpendSync, args: %{"scheduled" => true}}
     ]}
  ]

config :logger, :console,
  format: "$time $metadata[$level] $message\n",
  metadata: [:request_id, :account_id]

cors_headers = [
  "Authorization",
  "Content-Type",
  "Accept",
  "Origin",
  "X-Client-Version",
  "X-Request-Id",
  "X-Stabileo-AI-Operation",
  "X-Stabileo-AI-Session",
  "X-Stabileo-AI-Attempt",
  "X-Stabileo-AI-Reservation",
  "X-Stabileo-AI-Step",
  "Anthropic-Version",
  "Anthropic-Dangerous-Direct-Browser-Access",
  "X-Stainless-Arch",
  "X-Stainless-Helper-Method",
  "X-Stainless-Lang",
  "X-Stainless-OS",
  "X-Stainless-Package-Version",
  "X-Stainless-Retry-Count",
  "X-Stainless-Runtime",
  "X-Stainless-Runtime-Version",
  "X-Stainless-Timeout"
]

config :cors_plug,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  headers: cors_headers,
  expose: ["X-App-Version"]

import_config "#{config_env()}.exs"
