import Config

if config_env() == :prod do
  database_url =
    StabileoUtils.fetch_env!("DATABASE_URL", "For example: ecto://USER:PASS@HOST/DATABASE")

  config :stabileo_repo, StabileoRepo.Repo,
    url: database_url,
    ssl: StabileoUtils.fetch_env("DATABASE_SSL") == "true",
    pool_size: StabileoUtils.fetch_env_integer("POOL_SIZE", 10)

  # Caddy proxies on the same host: without loopback here every client reads as 127.0.0.1.
  config :stabileo_repo,
    trusted_proxies:
      "TRUSTED_PROXIES"
      |> StabileoUtils.fetch_env("127.0.0.1,::1")
      |> String.split(",", trim: true)
      |> Enum.map(&String.trim/1)

  secret_key_base =
    StabileoUtils.fetch_env!(
      "SECRET_KEY_BASE",
      "You can generate one by running: mix phx.gen.secret"
    )

  config :stabileo_marketing,
    meta_pixel_id: StabileoUtils.fetch_env("META_PIXEL_ID"),
    meta_capi_access_token: StabileoUtils.fetch_env("META_CAPI_ACCESS_TOKEN"),
    meta_capi_test_event_code: StabileoUtils.fetch_env("META_CAPI_TEST_EVENT_CODE"),
    gtm_container_id: StabileoUtils.fetch_env("GTM_CONTAINER_ID"),
    meta_ads_account_id: StabileoUtils.fetch_env("META_ADS_ACCOUNT_ID"),
    meta_ads_access_token: StabileoUtils.fetch_env("META_ADS_ACCESS_TOKEN"),
    tiktok_pixel_id: StabileoUtils.fetch_env("TIKTOK_PIXEL_ID"),
    tiktok_events_access_token: StabileoUtils.fetch_env("TIKTOK_EVENTS_ACCESS_TOKEN"),
    tiktok_test_event_code: StabileoUtils.fetch_env("TIKTOK_TEST_EVENT_CODE"),
    x_pixel_id: StabileoUtils.fetch_env("X_PIXEL_ID"),
    x_conversions_access_token: StabileoUtils.fetch_env("X_CONVERSIONS_ACCESS_TOKEN"),
    x_sign_up_event_id: StabileoUtils.fetch_env("X_SIGN_UP_EVENT_ID"),
    x_first_save_event_id: StabileoUtils.fetch_env("X_FIRST_SAVE_EVENT_ID"),
    x_activation_event_id: StabileoUtils.fetch_env("X_ACTIVATION_EVENT_ID")

  host = StabileoUtils.fetch_env!("PHX_HOST")
  app_url = StabileoUtils.fetch_env("APP_URL", "https://#{host}") |> String.trim_trailing("/")
  port = StabileoUtils.fetch_env_integer("PORT", 4100)
  bind_address = StabileoUtils.fetch_env("BIND_ADDRESS", "127.0.0.1")

  bind_ip =
    case bind_address |> String.to_charlist() |> :inet.parse_address() do
      {:ok, ip} ->
        ip

      {:error, _} ->
        raise "environment variable BIND_ADDRESS must be an IP address, got #{inspect(bind_address)}"
    end

  config :stabileo_web, StabileoWeb.Endpoint,
    url: [host: host, port: 443, scheme: "https"],
    http: [ip: bind_ip, port: port],
    secret_key_base: secret_key_base,
    server: true

  config :stabileo_auth,
    jwt_secret:
      StabileoUtils.fetch_env!(
        "JWT_SECRET",
        "You can generate one by running: mix phx.gen.secret 64"
      ),
    access_token_ttl: StabileoUtils.fetch_env_integer("ACCESS_TOKEN_TTL", 900),
    refresh_token_ttl: StabileoUtils.fetch_env_integer("REFRESH_TOKEN_TTL", 604_800),
    admin_refresh_token_ttl: StabileoUtils.fetch_env_integer("ADMIN_REFRESH_TOKEN_TTL", 14_400),
    admin_password_login: false,
    admin_frontend_url:
      StabileoUtils.fetch_env!("ADMIN_FRONTEND_URL", "The URL the admin site is served from."),
    app_frontend_url: app_url,
    admin_domains:
      "ADMIN_DOMAINS"
      |> StabileoUtils.fetch_env("lambdaclass.com,ergodicgroup.com")
      |> String.split(",", trim: true)
      |> Enum.map(&String.trim/1),
    geoip:
      (case StabileoUtils.fetch_env("GEOIP_DATABASE", "dbip-city-lite") do
         "off" -> nil
         source -> source
       end)

  config :stabileo_auth, :google_oauth,
    client_id: StabileoUtils.fetch_env("GOOGLE_CLIENT_ID"),
    client_secret: StabileoUtils.fetch_env("GOOGLE_CLIENT_SECRET"),
    app_client_id: StabileoUtils.fetch_env("GOOGLE_APP_CLIENT_ID"),
    app_client_secret: StabileoUtils.fetch_env("GOOGLE_APP_CLIENT_SECRET"),
    redirect_uri:
      StabileoUtils.fetch_env!("API_URL", "The public URL of this backend.") <>
        "/api/v1/admin/auth/google/callback",
    app_redirect_uri: app_url <> "/api/v1/auth/google/callback"

  config :stabileo_ai,
    openrouter: [api_key: StabileoUtils.fetch_env("OPENROUTER_API_KEY")],
    payments: [
      source: StabileoUtils.fetch_env("AI_PAYMENT_SOURCE"),
      stripe_secret_key: StabileoUtils.fetch_env("STRIPE_SECRET_KEY"),
      stripe_webhook_secret: StabileoUtils.fetch_env("STRIPE_WEBHOOK_SECRET")
    ]

  config :stabileo_billing,
    config: [
      provider: StabileoUtils.fetch_env("BILLING_PROVIDER"),
      app_url: app_url,
      simulated: [
        webhook_secret:
          StabileoUtils.fetch_env("BILLING_SIMULATOR_SECRET") ||
            :crypto.hash(:sha256, "billing-simulator:" <> secret_key_base)
            |> Base.encode16(case: :lower)
      ],
      paddle: [
        environment: StabileoUtils.fetch_env("PADDLE_ENVIRONMENT", "sandbox"),
        api_key: StabileoUtils.fetch_env("PADDLE_API_KEY"),
        client_token: StabileoUtils.fetch_env("PADDLE_CLIENT_TOKEN"),
        webhook_secret: StabileoUtils.fetch_env("PADDLE_WEBHOOK_SECRET")
      ]
    ]

  config :cors_plug,
    origin:
      "CORS_ALLOWED_ORIGINS"
      |> StabileoUtils.fetch_env("")
      |> String.split(",", trim: true)
      |> Enum.map(&String.trim/1)

  # The ledger's HMAC key is derived from SECRET_KEY_BASE unless PRIVACY_LEDGER_KEY gives one:
  # like it, it never lives in the database or its backups. The previous ones only read.
  derive_ledger_key =
    &Plug.Crypto.KeyGenerator.generate(&1, "stabileo privacy ledger", length: 32)

  ledger_key = fn name ->
    case StabileoUtils.fetch_env(name) do
      key when is_binary(key) and byte_size(key) >= 32 -> key
      nil -> nil
      _short -> raise "#{name} must be at least 32 bytes"
    end
  end

  previous_secret = StabileoUtils.fetch_env("PRIVACY_LEDGER_PREVIOUS_SECRET_KEY_BASE")

  config :stabileo_repo, hold_until_verified: true

  config :stabileo_privacy,
    ledger: [
      path:
        StabileoUtils.fetch_env(
          "PRIVACY_LEDGER_PATH",
          "/srv/stabileo/privacy-ledger/erasures.log"
        ),
      witness:
        StabileoUtils.fetch_env(
          "PRIVACY_LEDGER_WITNESS_PATH",
          "/srv/stabileo/privacy-witness/head"
        ),
      separate_device:
        StabileoUtils.fetch_env("PRIVACY_LEDGER_SEPARATE_DEVICE", "false") == "true",
      key: ledger_key.("PRIVACY_LEDGER_KEY") || derive_ledger_key.(secret_key_base),
      previous_keys:
        Enum.reject(
          [
            ledger_key.("PRIVACY_LEDGER_PREVIOUS_KEY"),
            previous_secret && derive_ledger_key.(previous_secret)
          ],
          &is_nil/1
        )
    ]
end
