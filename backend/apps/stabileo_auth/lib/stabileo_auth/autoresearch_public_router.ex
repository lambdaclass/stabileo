defmodule StabileoAuth.AutoresearchPublicRouter do
  @moduledoc "Mounted at /api/v1/autoresearch/public by `StabileoWeb.Router`."

  use Phoenix.Router, helpers: false

  import Phoenix.Controller

  pipeline :public_read do
    plug(:accepts, ["json"])
    plug(StabileoUtils.Plugs.VersionHeader)
    plug(StabileoRepo.Plugs.RequestMetadata)

    plug(StabileoUtils.Plugs.RateLimit,
      bucket: :autoresearch_public_read,
      limit: 120,
      period_ms: 60_000
    )
  end

  pipeline :public_submit do
    plug(:accepts, ["json"])
    plug(StabileoUtils.Plugs.VersionHeader)
    plug(StabileoRepo.Plugs.RequestMetadata)

    plug(StabileoUtils.Plugs.RateLimit,
      bucket: :autoresearch_submissions,
      limit: 5,
      period_ms: 3_600_000
    )
  end

  scope "/", StabileoAuth.Controllers do
    pipe_through(:public_read)

    get("/", AutoresearchPublicController, :show)
  end

  scope "/", StabileoAuth.Controllers do
    pipe_through(:public_submit)

    post("/submissions", AutoresearchPublicController, :create_submission)
  end
end
