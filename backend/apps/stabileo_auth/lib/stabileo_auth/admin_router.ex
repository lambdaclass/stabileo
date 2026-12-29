defmodule StabileoAuth.AdminRouter do
  @moduledoc "Mounted at /api/v1/admin by `StabileoWeb.Router`."

  use Phoenix.Router, helpers: false

  import Phoenix.Controller

  pipeline :api do
    plug(:accepts, ["json"])
    plug(StabileoUtils.Plugs.VersionHeader)
    plug(StabileoRepo.Plugs.RequestMetadata)
  end

  pipeline :oauth do
    plug(:fetch_session)
    plug(StabileoRepo.Plugs.RequestMetadata)
  end

  pipeline :admin_authenticated do
    plug(StabileoAuth.Plugs.Authenticate, app: "admin")
  end

  scope "/auth", StabileoAuth.Controllers.Admin do
    pipe_through(:oauth)

    get("/google", OAuthController, :request)
    get("/google/callback", OAuthController, :callback)
  end

  scope "/auth", StabileoAuth.Controllers.Admin do
    pipe_through(:api)

    get("/config", AuthController, :config)
    post("/oauth/exchange", OAuthController, :exchange)
    post("/login", AuthController, :login)
    post("/refresh", AuthController, :refresh)
    delete("/logout", AuthController, :logout)
  end

  scope "/", StabileoAuth.Controllers.Admin do
    pipe_through([:api, :admin_authenticated])

    get("/auth/me", AuthController, :me)

    get("/users", UserController, :index)
    get("/users/map", UserController, :map)
    put("/users/:id/annotation", UserController, :annotate)
    get("/users/:id", UserController, :show)
    post("/users/:id/disable", UserController, :disable)
    post("/users/:id/enable", UserController, :enable)
    post("/users/:id/force-logout", UserController, :force_logout)

    get("/settings", SettingsController, :show)
    put("/settings", SettingsController, :update)

    get("/autoresearch", AutoresearchController, :show)
    put("/autoresearch/config", AutoresearchController, :update_config)
    put("/autoresearch/keys/:provider", AutoresearchController, :set_key)
    delete("/autoresearch/keys/:provider", AutoresearchController, :clear_key)
    post("/autoresearch/keys/:provider/verify", AutoresearchController, :verify_key)
    post("/autoresearch/worker-token", AutoresearchController, :generate_worker_token)
    delete("/autoresearch/worker-token", AutoresearchController, :revoke_worker_token)
    get("/autoresearch/runs", AutoresearchController, :index_runs)
    post("/autoresearch/runs", AutoresearchController, :create_run)
    post("/autoresearch/runs/batch", AutoresearchController, :create_batch)
    patch("/autoresearch/runs/:id/priority", AutoresearchController, :update_priority)
    post("/autoresearch/runs/:id/requeue", AutoresearchController, :requeue_run)
    get("/autoresearch/runs/:id/proof", AutoresearchController, :show_proof)
    post("/autoresearch/runs/:id/cancel", AutoresearchController, :cancel_run)
    get("/autoresearch/submissions", AutoresearchController, :index_submissions)
    patch("/autoresearch/submissions/:id", AutoresearchController, :triage_submission)
    post("/autoresearch/submissions/:id/promote", AutoresearchController, :promote_submission)

    get("/allowed-emails", AllowedEmailController, :index)
    post("/allowed-emails", AllowedEmailController, :create)
    delete("/allowed-emails/:id", AllowedEmailController, :delete)

    get("/audit-log", AuditLogController, :index)

    get("/institutions", InstitutionController, :index)
    get("/institutions/options", InstitutionController, :options)
    post("/institutions", InstitutionController, :create)
    get("/institutions/:id", InstitutionController, :show)
    put("/institutions/:id", InstitutionController, :update)
    delete("/institutions/:id", InstitutionController, :delete)
  end
end
