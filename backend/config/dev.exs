import Config

instance = System.get_env("INST", "0") |> String.to_integer()

db_name =
  if instance == 0,
    do: "stabileo_dev",
    else: "stabileo_dev_#{instance}"

backend_port = 4100 + instance * 10
web_port = 4000 + instance * 10
admin_port = 4001 + instance * 10
app_url = System.get_env("APP_URL", "http://localhost:#{web_port}")

config :stabileo_repo, StabileoRepo.Repo,
  username: System.get_env("PGUSER", "postgres"),
  password: System.get_env("PGPASSWORD", "postgres"),
  hostname: System.get_env("PGHOST", "localhost"),
  port: String.to_integer(System.get_env("PGPORT", "5452")),
  database: System.get_env("DEV_DB", db_name),
  stacktrace: true,
  show_sensitive_data_on_connection_error: true,
  pool_size: 10

bind_ip = if System.get_env("BIND") == "all", do: {0, 0, 0, 0}, else: {127, 0, 0, 1}

config :stabileo_web, StabileoWeb.Endpoint,
  http: [ip: bind_ip, port: String.to_integer(System.get_env("PORT", "#{backend_port}"))],
  check_origin: false,
  code_reloader: true,
  debug_errors: true,
  secret_key_base:
    "dev-secret-key-base-must-be-at-least-64-bytes-long-for-security-purposes-here",
  watchers: []

config :stabileo_auth,
  jwt_secret: "dev-jwt-secret-key-must-be-at-least-32-bytes-long",
  access_token_ttl: 900,
  refresh_token_ttl: 604_800,
  admin_refresh_token_ttl: 14_400,
  admin_domains: ["lambdaclass.com", "ergodicgroup.com", "stabileo.com"],
  admin_password_login: true,
  admin_frontend_url: "http://localhost:#{admin_port}",
  app_frontend_url: app_url,
  geoip: System.get_env("GEOIP_DATABASE")

app_google_client_id = System.get_env("GOOGLE_APP_CLIENT_ID", "")

if app_google_client_id == "" do
  config :stabileo_auth, app_google_strategy: StabileoAuth.DevGoogle, dev_google: true
end

config :stabileo_auth, :google_oauth,
  client_id: System.get_env("GOOGLE_CLIENT_ID", ""),
  client_secret: System.get_env("GOOGLE_CLIENT_SECRET", ""),
  redirect_uri: "http://localhost:#{backend_port}/api/v1/admin/auth/google/callback",
  app_client_id: if(app_google_client_id == "", do: "dev", else: app_google_client_id),
  app_client_secret:
    if(app_google_client_id == "",
      do: "dev",
      else: System.get_env("GOOGLE_APP_CLIENT_SECRET", "")
    ),
  app_redirect_uri: "#{app_url}/api/v1/auth/google/callback"

config :stabileo_privacy,
  ledger: [
    path: Path.expand("~/.local/share/stabileo/privacy-ledger-#{db_name}.log"),
    key: "dev-privacy-ledger-key-at-least-32-bytes-long",
    auto_init: true
  ]

config :logger, :console, format: "[$level] $message\n"

config :phoenix, :stacktrace_depth, 20

config :phoenix, :plug_init_mode, :runtime

config :cors_plug,
  origin: [
    "http://localhost:#{web_port}",
    "http://localhost:#{admin_port}",
    "http://localhost:4173"
  ]

config :stabileo_billing,
  config: [
    provider: System.get_env("BILLING_PROVIDER", "simulated"),
    simulated: [webhook_secret: System.get_env("BILLING_SIMULATOR_SECRET", "sim_dev_secret")],
    paddle: [
      environment: System.get_env("PADDLE_ENVIRONMENT", "sandbox"),
      api_key: System.get_env("PADDLE_API_KEY"),
      client_token: System.get_env("PADDLE_CLIENT_TOKEN"),
      webhook_secret: System.get_env("PADDLE_WEBHOOK_SECRET")
    ]
  ]

config :stabileo_ai,
  payments: [
    source: System.get_env("AI_PAYMENT_SOURCE"),
    stripe_secret_key: System.get_env("STRIPE_SECRET_KEY"),
    stripe_webhook_secret: System.get_env("STRIPE_WEBHOOK_SECRET")
  ],
  openrouter: [
    api_key: System.get_env("OPENROUTER_API_KEY"),
    base_url: System.get_env("OPENROUTER_BASE_URL")
  ]

config :stabileo_marketing,
  meta_pixel_id: System.get_env("META_PIXEL_ID"),
  meta_capi_access_token: System.get_env("META_CAPI_ACCESS_TOKEN"),
  meta_capi_test_event_code: System.get_env("META_CAPI_TEST_EVENT_CODE"),
  gtm_container_id: System.get_env("GTM_CONTAINER_ID"),
  tiktok_pixel_id: System.get_env("TIKTOK_PIXEL_ID"),
  tiktok_events_access_token: System.get_env("TIKTOK_EVENTS_ACCESS_TOKEN"),
  tiktok_test_event_code: System.get_env("TIKTOK_TEST_EVENT_CODE"),
  x_pixel_id: System.get_env("X_PIXEL_ID"),
  x_conversions_access_token: System.get_env("X_CONVERSIONS_ACCESS_TOKEN"),
  x_sign_up_event_id: System.get_env("X_SIGN_UP_EVENT_ID"),
  x_first_save_event_id: System.get_env("X_FIRST_SAVE_EVENT_ID"),
  x_activation_event_id: System.get_env("X_ACTIVATION_EVENT_ID")
