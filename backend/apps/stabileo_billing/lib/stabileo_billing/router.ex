defmodule StabileoBilling.Router do
  @moduledoc "Mounted at /api/v1/billing by `StabileoWeb.Router`."

  use Phoenix.Router, helpers: false

  import Phoenix.Controller

  pipeline :public do
    plug(:accepts, ["json"])
    plug(StabileoUtils.Plugs.VersionHeader)
    plug(StabileoRepo.Plugs.RequestMetadata)
  end

  pipeline :api do
    plug(:accepts, ["json"])
    plug(StabileoUtils.Plugs.VersionHeader)
    plug(StabileoRepo.Plugs.RequestMetadata)
    plug(StabileoAuth.Plugs.Authenticate)
  end

  pipeline :notification do
    plug(:accepts, ["json"])
    plug(StabileoRepo.Plugs.RequestMetadata)
  end

  scope "/webhooks", StabileoBilling.Controllers do
    pipe_through(:notification)

    post("/:provider", WebhookController, :receive)
  end

  scope "/", StabileoBilling.Controllers do
    pipe_through(:public)

    get("/config", BillingController, :config)
    get("/catalog", BillingController, :catalog)
  end

  scope "/", StabileoBilling.Controllers do
    pipe_through(:api)

    get("/account", BillingController, :account)
    get("/account/credits", BillingController, :credit_history)
    get("/account/transactions", BillingController, :transactions)
    get("/account/orders", BillingController, :orders)
    post("/checkout", BillingController, :checkout)
    post("/orders/:id/refresh", BillingController, :refresh)
    post("/subscription/cancel", BillingController, :cancel)
    post("/subscription/reactivate", BillingController, :reactivate)
    post("/subscription/change", BillingController, :change)
    post("/subscription/payment-method", BillingController, :payment_method)
    get("/portal", BillingController, :portal)
    get("/transactions/:id/receipt", BillingController, :receipt)
    post("/simulator/orders/:id/pay", SimulatorController, :pay)
    get("/spend", SpendController, :show)
    put("/spend/limits", SpendController, :set_limits)
    post("/spend/estimates", SpendController, :estimate)
    post("/spend/reservations", SpendController, :reserve)
    get("/spend/reservations", SpendController, :lookup)
    get("/spend/reservations/:id", SpendController, :hold)
    post("/spend/reservations/:id/close", SpendController, :close)
    post("/spend/reservations/:id/simulate", SpendController, :simulate)
    get("/spend/history", SpendController, :history)
    post("/sandbox/ai/chat/completions", SandboxAiController, :chat)
  end
end
