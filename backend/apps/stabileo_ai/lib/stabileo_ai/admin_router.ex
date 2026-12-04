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
    get("/models", ModelController, :index)
    put("/models/:provider", ModelController, :update)
    get("/accounts/:id", AccountController, :show)
    post("/accounts/:id/grants", AccountController, :grant)
  end
end
