import Config

instance = System.get_env("INST", "0") |> String.to_integer()
inst_suffix = if instance == 0, do: "", else: "_#{instance}"

config :stabileo_repo, StabileoRepo.Repo,
  username: System.get_env("PGUSER", "postgres"),
  password: System.get_env("PGPASSWORD", "postgres"),
  hostname: System.get_env("PGHOST", "localhost"),
  port: String.to_integer(System.get_env("PGPORT", "5452")),
  database: "stabileo_test#{System.get_env("MIX_TEST_PARTITION")}#{inst_suffix}",
  pool: Ecto.Adapters.SQL.Sandbox,
  pool_size: max(System.schedulers_online() * 2, 16)

config :stabileo_marketing, Oban, testing: :manual

config :stabileo_marketing, StabileoMarketing.HttpClient, StabileoMarketing.HttpStub

config :stabileo_web, StabileoWeb.Endpoint,
  http: [ip: {127, 0, 0, 1}, port: 4102 + instance * 10],
  secret_key_base:
    "test-secret-key-base-must-be-at-least-64-bytes-long-for-security-purposes-test",
  server: false

config :stabileo_auth,
  jwt_secret: "test-jwt-secret-key-must-be-at-least-32-bytes-long",
  access_token_ttl: 900,
  refresh_token_ttl: 604_800,
  admin_refresh_token_ttl: 14_400,
  admin_domains: ["example.com"],
  admin_password_login: true,
  admin_frontend_url: "http://localhost:4001",
  app_frontend_url: "http://localhost:4000",
  google_strategy: StabileoAuth.GoogleStrategyStub

config :stabileo_auth, :google_oauth,
  client_id: "test-google-client-id",
  client_secret: "test-google-client-secret",
  app_client_id: "test-google-app-client-id",
  app_client_secret: "test-google-app-client-secret",
  redirect_uri: "http://localhost:4102/api/v1/admin/auth/google/callback",
  app_redirect_uri: "http://localhost:4000/api/v1/auth/google/callback"

config :stabileo_utils, rate_limit: false

config :stabileo_ai, StabileoAi.Upstream, StabileoAi.UpstreamStub

config :stabileo_ai, StabileoAi.Payments.Http, StabileoAi.PaymentsHttpStub

config :stabileo_ai, StabileoAi.Generations.Http, StabileoAi.GenerationsStub

config :stabileo_ai,
  payments: [
    source: "stripe",
    stripe_secret_key: "sk_test_secret",
    stripe_webhook_secret: "whsec_test_secret"
  ],
  openrouter: [api_key: "test-openrouter-key"]

config :stabileo_billing, StabileoBilling.Http, StabileoBilling.HttpStub

config :stabileo_billing, live_allowed: System.get_env("BILLING_LIVE_BUILD") == "1"

config :stabileo_billing,
  config: [
    provider: "simulated",
    app_url: "http://localhost:4000",
    simulated: [webhook_secret: "sim_test_secret"],
    paddle: [
      environment: "sandbox",
      api_key: "pdl_sdbx_apikey_fake-for-tests",
      client_token: "test_0123456789abcdef0123456789",
      webhook_secret: "pdl_ntfset_test_secret"
    ]
  ]

config :stabileo_insights, retention: false
config :stabileo_privacy, retention: false

config :stabileo_assignments, retention: false

config :logger, level: :warning

config :phoenix, :plug_init_mode, :runtime

config :cors_plug, origin: ["http://localhost:4000"]

# These keys in config.exs or runtime.exs would hand production a 1-round password hash.
config :argon2_elixir, t_cost: 1, m_cost: 8

config :stabileo_auth,
  sync_institutions_on_boot: false,
  community_ttl_ms: 0,
  autoresearch_public_ttl_ms: 0

config :stabileo_auth,
       StabileoAuth.Autoresearch.HttpClient,
       StabileoAuth.AutoresearchHttpStub
