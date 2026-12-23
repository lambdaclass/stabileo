defmodule StabileoPrivacy.AdminRouter do
  @moduledoc "Mounted at /api/v1/admin/privacy by `StabileoWeb.Router`."

  use Phoenix.Router, helpers: false

  import Phoenix.Controller

  pipeline :api do
    plug(:accepts, ["json"])
    plug(StabileoUtils.Plugs.VersionHeader)
    plug(StabileoRepo.Plugs.RequestMetadata)
    plug(StabileoAuth.Plugs.Authenticate, app: "admin")
  end

  scope "/", StabileoPrivacy.Controllers.Admin do
    pipe_through(:api)

    get("/requests", RequestController, :index)
    post("/requests", RequestController, :create)
    get("/requests/:id", RequestController, :show)
    put("/requests/:id", RequestController, :update)
    get("/requests/:id/impact", RequestController, :impact)
    post("/requests/:id/verify", RequestController, :verify)
    post("/requests/:id/link", RequestController, :link)
    post("/requests/:id/no-account", RequestController, :without_account)
    post("/requests/:id/deliveries", RequestController, :delivery)
    post("/requests/:id/close", RequestController, :close)
    post("/requests/:id/restrict", RequestController, :restrict)
    post("/requests/:id/execute", RequestController, :execute)
    post("/requests/:id/review", RequestController, :review)
    put("/tasks/:id", TaskController, :update)
  end
end
