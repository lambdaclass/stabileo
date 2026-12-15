defmodule StabileoAuth.AutoresearchWorkerRouter do
  @moduledoc "Mounted at /api/v1/autoresearch/worker by `StabileoWeb.Router`."

  use Phoenix.Router, helpers: false

  import Phoenix.Controller

  pipeline :worker_api do
    plug(:accepts, ["json"])
    plug(StabileoUtils.Plugs.VersionHeader)
    plug(StabileoRepo.Plugs.RequestMetadata)
    plug(StabileoAuth.Plugs.AuthenticateWorker)
  end

  scope "/", StabileoAuth.Controllers do
    pipe_through(:worker_api)

    post("/claim", AutoresearchWorkerController, :claim)
    post("/runs/:id/heartbeat", AutoresearchWorkerController, :heartbeat)
    post("/runs/:id/complete", AutoresearchWorkerController, :complete)
  end
end
