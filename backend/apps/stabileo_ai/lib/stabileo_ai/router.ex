defmodule StabileoAi.Router do
  @moduledoc "Mounted at /api/v1/ai by `StabileoWeb.Router`."

  use Phoenix.Router, helpers: false

  import Phoenix.Controller

  pipeline :api do
    plug(StabileoAi.Plugs.Confidential)
    plug(:accepts, ["json"])
    plug(StabileoUtils.Plugs.VersionHeader)
    plug(StabileoRepo.Plugs.RequestMetadata)
    plug(StabileoAuth.Plugs.Authenticate)
  end

  pipeline :notification do
    plug(:accepts, ["json"])
    plug(StabileoRepo.Plugs.RequestMetadata)
  end

  scope "/payments", StabileoAi.Controllers do
    pipe_through(:notification)

    post("/stripe/webhook", WebhookController, :stripe)
  end

  scope "/", StabileoAi.Controllers do
    pipe_through(:api)

    get("/account", AccountController, :show)
    get("/usage", AccountController, :usage)
    get("/purchases", PurchaseController, :index)
    post("/purchases", PurchaseController, :create)
    post("/purchases/:id/refresh", PurchaseController, :refresh)
    post("/anthropic/v1/messages", ProxyController, :anthropic)
    post("/openai/v1/chat/completions", ProxyController, :openai)
    post("/gemini/v1/chat/completions", ProxyController, :gemini)
  end
end
