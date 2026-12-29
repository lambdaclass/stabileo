defmodule StabileoMarketing.AdminRouter do
  @moduledoc "Mounted at /api/v1/admin/marketing by `StabileoWeb.Router`."

  use Phoenix.Router, helpers: false

  import Phoenix.Controller

  pipeline :api do
    plug(:accepts, ["json"])
    plug(StabileoUtils.Plugs.VersionHeader)
    plug(StabileoRepo.Plugs.RequestMetadata)
    plug(StabileoAuth.Plugs.Authenticate, app: "admin")
  end

  scope "/", StabileoMarketing.Controllers.Admin do
    pipe_through(:api)

    get("/settings", SettingsController, :show)
    get("/acquisition", AcquisitionController, :show)
    get("/ad-accounts", AdAccountsController, :show)
    get("/lifecycle", LifecycleController, :show)
    get("/active-definition", ActiveDefinitionController, :show)
    put("/active-definition", ActiveDefinitionController, :update)

    get("/spend", SpendController, :index)
    post("/spend", SpendController, :create)
    post("/spend/import", SpendController, :import)
    post("/spend/sync", SpendController, :sync)
    delete("/spend/:id", SpendController, :delete)
  end
end
