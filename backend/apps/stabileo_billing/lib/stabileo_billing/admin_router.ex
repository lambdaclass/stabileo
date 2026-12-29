defmodule StabileoBilling.AdminRouter do
  @moduledoc """
  Mounted at /api/v1/admin/billing by `StabileoWeb.Router`. Every route needs an admin with a billing
  role: reads `viewer`, changes `manager` (`StabileoBilling.Plugs.Finance`).
  """

  use Phoenix.Router, helpers: false

  import Phoenix.Controller

  pipeline :api do
    plug(:accepts, ["json", "csv"])
    plug(StabileoUtils.Plugs.VersionHeader)
    plug(StabileoRepo.Plugs.RequestMetadata)
    plug(StabileoAuth.Plugs.Authenticate, app: "admin")
    plug(StabileoBilling.Plugs.Finance)
  end

  scope "/", StabileoBilling.Controllers.Admin do
    pipe_through(:api)

    get("/overview", BillingController, :overview)
    put("/enabled", BillingController, :set_enabled)
    get("/products", BillingController, :products)
    post("/products", BillingController, :create_product)
    post("/products/:id/prices", BillingController, :create_price)
    post("/prices/:id/activate", BillingController, :activate_price)
    post("/prices/:id/withdraw", BillingController, :withdraw_price)
    post("/prices/:id/link", BillingController, :link_price)
    post("/prices/:id/push", BillingController, :push_price)
    get("/subscriptions", BillingController, :subscriptions)
    post("/subscriptions/:id/cancel", BillingController, :cancel_subscription)
    get("/transactions", BillingController, :transactions)
    post("/transactions/:id/refunds", BillingController, :refund)
    get("/refund-requests", BillingController, :refund_requests)
    post("/refund-requests/:id/settle", BillingController, :settle_refund_request)
    get("/adjustments", BillingController, :adjustments)
    post("/adjustments/:id/restore", BillingController, :restore_chargeback)
    post("/adjustments/:id/pair", BillingController, :pair_reversal)
    get("/orders", BillingController, :orders)
    get("/holds", BillingController, :holds)
    get("/accounts/:id/ledger", BillingController, :ledger)
    get("/events", BillingController, :events)
    post("/events/:id/retry", BillingController, :retry_event)
    get("/issues", BillingController, :issues)
    post("/issues/:id/resolve", BillingController, :resolve_issue)
    get("/issues/:id/evidence", BillingController, :issue_evidence)
    post("/issues/:id/close-verified", BillingController, :close_verified_issue)
    post("/grants", BillingController, :grant)
    put("/policy", BillingController, :set_policy)
    put("/sales", BillingController, :set_sales)
    get("/access", BillingController, :access)
    put("/access/:email", BillingController, :set_access)
    get("/metrics", BillingController, :metrics)
    get("/ai-costs", BillingController, :ai_costs)
    get("/export", BillingController, :export)
    get("/audit", BillingController, :audit)
    post("/reconcile", BillingController, :reconcile)
    post("/simulator/:action/:id", BillingController, :simulate)
    post("/simulator/flush", BillingController, :flush)
  end
end
