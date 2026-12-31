defmodule StabileoAi.AdminRouter do
  @moduledoc "Mounted at /api/v1/admin/ai by `StabileoWeb.Router`."

  use Phoenix.Router, helpers: false

  import Phoenix.Controller

  pipeline :api do
    plug(:accepts, ["json"])
    plug(StabileoUtils.Plugs.VersionHeader)
    plug(StabileoRepo.Plugs.RequestMetadata)
    plug(StabileoAuth.Plugs.Authenticate, app: "admin")
  end

  scope "/", StabileoAi.Controllers.Admin do
    pipe_through(:api)

    get("/summary", AccountController, :summary)
    get("/accounts", AccountController, :index)
    get("/payments", PaymentController, :index)
    get("/model", ModelController, :show)
    put("/model", ModelController, :update)
    get("/provider", ProviderController, :show)
    post("/provider/refresh", ProviderController, :refresh)
    put("/provider/settings", ProviderController, :settings)
    post("/provider/channel/test", ProviderController, :test)
    post("/provider/alerts/:id/acknowledge", ProviderController, :acknowledge)
    post("/provider/limit", LimitController, :change)
    put("/provider/limit/raise", LimitController, :authorize_raise)
    delete("/provider/limit/raise", LimitController, :stop_raise)
    get("/accounts/:id", AccountController, :show)
    post("/accounts/:id/grants", AccountController, :grant)
  end
end
