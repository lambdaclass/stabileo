defmodule StabileoPrivacy.Router do
  @moduledoc "Mounted at /api/v1/privacy by `StabileoWeb.Router`."

  use Phoenix.Router, helpers: false

  import Phoenix.Controller

  pipeline :api do
    plug(:accepts, ["json"])
    plug(StabileoUtils.Plugs.VersionHeader)
    plug(StabileoRepo.Plugs.RequestMetadata)
  end

  pipeline :authenticated do
    plug(StabileoAuth.Plugs.Authenticate)

    plug(StabileoUtils.Plugs.RateLimit,
      bucket: :privacy_erasure,
      limit: 10,
      period_ms: 60_000,
      key: :account
    )
  end

  pipeline :public_limit do
    plug(StabileoUtils.Plugs.RateLimit, bucket: :privacy_requests, limit: 5, period_ms: 60_000)
  end

  scope "/", StabileoPrivacy.Controllers do
    pipe_through([:api, :authenticated])

    get("/erasure/impact", ErasureController, :impact)
    post("/erasure", ErasureController, :create)
  end

  scope "/", StabileoPrivacy.Controllers do
    pipe_through([:api, :public_limit])

    post("/requests", PublicRequestController, :create)
  end
end
