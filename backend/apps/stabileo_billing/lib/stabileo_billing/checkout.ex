defmodule StabileoBilling.Checkout do
  @moduledoc """
  Opening a checkout and asking how it went. The order is written, under a lock on the account,
  before the person leaves for the provider's page; the same open order is handed back when the
  person asks again for the same price, so two tabs or a double click open one checkout. Whether it
  was paid is only ever asked of the provider: the browser's return proves nothing.
  """

  import Ecto.Query

  require Logger

  alias StabileoBilling.{Catalog, Customers, Fulfillment}
  alias StabileoBilling.Paddle.Payload
  alias StabileoRepo.{Listing, Repo}
  alias StabileoRepo.Schemas.{Account, BillingOrder, BillingSubscription}
  alias StabileoUtils.RateLimit

  @reuse_s 30 * 60
  @order_ttl_s 24 * 3600
  @starts_per_minute 10

  def start(%Account{} = account, params) do
    with {:ok, provider} <- StabileoBilling.fetch_provider(),
         :ok <- rate_limit(:billing_checkout, account.id, @starts_per_minute),
         {:ok, price} <- Catalog.get_price(params["price_id"]),
         :ok <- on_sale(price),
         {:ok, external_price} <- Catalog.external_price(price, provider) do
      open(account, provider, price, external_price)
    end
  end

  defp open(account, provider, price, external_price) do
    case Repo.transaction(fn -> open_locked(account, provider, price, external_price) end) do
      {:ok, order} -> {:ok, order, provider.client_config()}
      error -> error
    end
  end

  defp open_locked(account, provider, price, external_price) do
    lock_account(account.id)

    with :ok <- allowed(account, provider, price),
         {:ok, order} <- reuse_or_open(account, provider, price, external_price) do
      order
    else
      {:error, reason} -> Repo.rollback(reason)
    end
  end

  defp on_sale(%{is_active: true, product: %{is_active: true}}), do: :ok
  defp on_sale(_price), do: {:error, {:validation, %{"price_id" => ["is not on sale"]}}}

  defp allowed(account, provider, %{product: %{kind: "plan"}} = price) do
    cond do
      not price_recurring?(price) ->
        {:error, {:validation, %{"price_id" => ["is not a subscription"]}}}

      live_subscription(account.id, provider.mode()) ->
        {:error, :billing_already_subscribed}

      true ->
        :ok
    end
  end

  defp allowed(account, provider, %{product: %{kind: "credit_pack"}}) do
    case StabileoBilling.Eligibility.top_up(account.id, provider.mode()) do
      %{allowed: true} -> :ok
      %{reason: "plan_required"} -> {:error, :billing_plan_required}
      %{reason: reason} -> {:error, {:billing_top_up_not_allowed, reason}}
    end
  end

  defp price_recurring?(price), do: StabileoRepo.Schemas.BillingPrice.recurring?(price)

  def live_subscription(account_id, mode) do
    Repo.one(
      from(s in BillingSubscription,
        where:
          s.account_id == ^account_id and s.mode == ^mode and
            s.status in ^BillingSubscription.live_statuses(),
        order_by: [desc: s.inserted_at],
        limit: 1,
        preload: [price: :product]
      )
    )
  end

  defp reuse_or_open(account, provider, price, external_price) do
    cutoff = DateTime.add(DateTime.utc_now(), -@reuse_s)

    open =
      Repo.one(
        from(o in BillingOrder,
          where:
            o.account_id == ^account.id and o.provider == ^provider.name() and
              o.mode == ^provider.mode() and
              o.price_id == ^price.id and o.status == "open" and not is_nil(o.external_id) and
              o.inserted_at > ^cutoff,
          order_by: [desc: o.inserted_at],
          limit: 1
        )
      )

    if open, do: {:ok, open}, else: open_order(account, provider, price, external_price)
  end

  defp open_order(account, provider, price, external_price) do
    with {:ok, customer} <- Customers.ensure(account, provider),
         {:ok, order} <-
           %BillingOrder{}
           |> BillingOrder.create_changeset(%{
             account_id: account.id,
             provider: provider.name(),
             mode: provider.mode(),
             kind: if(price.product.kind == "plan", do: "subscription", else: "credit_pack"),
             price_id: price.id,
             expires_at:
               DateTime.add(DateTime.utc_now(), @order_ttl_s) |> DateTime.truncate(:second)
           })
           |> Repo.insert() do
      case provider.create_checkout(%{
             customer_id: customer.external_id,
             price_id: external_price,
             order_id: order.id,
             account_id: account.id
           }) do
        {:ok, %{external_id: id, url: url}} ->
          order
          |> BillingOrder.update_changeset(%{status: "open", external_id: id, checkout_url: url})
          |> Repo.update()

        {:error, reason} ->
          Logger.error(
            "billing order #{order.id}: checkout not created: #{StabileoBilling.Redact.reason(reason)}"
          )

          {:error, :billing_provider_error}
      end
    end
  end

  defp lock_account(account_id) do
    Repo.query!("SELECT pg_advisory_xact_lock(hashtext($1))", ["billing:" <> account_id])
  end

  @doc """
  Asks the provider for the order's transaction and applies it through `StabileoBilling.Fulfillment`,
  as a notification would. Called when the browser returns, and by reconciliation.
  """
  def refresh(%Account{id: account_id}, id) do
    with {:ok, uuid} <- cast(id),
         %BillingOrder{} = order <-
           Repo.get_by(BillingOrder, id: uuid, account_id: account_id) || {:error, :not_found},
         :ok <- rate_limit(:billing_refresh, account_id, 40) do
      sync(order)
      {:ok, Repo.get!(BillingOrder, order.id)}
    end
  end

  @doc "Applies the provider's current state of an order's transaction. Errors are logged and left for later."
  def sync(%BillingOrder{status: "open", external_id: external_id} = order)
      when is_binary(external_id) do
    with {:ok, module} <- StabileoBilling.module_for(order.provider),
         {:ok, raw} <- module.get_transaction(external_id),
         {:ok, txn} <- Payload.transaction(raw),
         {:ok, _row} <- Repo.transaction(fn -> apply_or_rollback(order, txn) end) do
      expire_if_old(order)
    else
      {:error, reason} ->
        Logger.info(
          "billing order #{order.id} not settled yet: #{StabileoBilling.Redact.reason(reason)}"
        )

        expire_if_old(order)
    end
  end

  def sync(order), do: {:ok, order}

  defp apply_or_rollback(order, txn) do
    case Fulfillment.apply_transaction(order.provider, order.mode, txn) do
      {:ok, row} -> row
      {:error, reason} -> Repo.rollback(reason)
    end
  end

  defp expire_if_old(order) do
    order = Repo.get!(BillingOrder, order.id)

    if (order.status == "open" and order.expires_at) &&
         DateTime.compare(order.expires_at, DateTime.utc_now()) == :lt,
       do: order |> BillingOrder.update_changeset(%{status: "expired"}) |> Repo.update(),
       else: {:ok, order}
  end

  def list(account_id, params) do
    from(o in BillingOrder, where: o.account_id == ^account_id, preload: [price: :product])
    |> Listing.paginate(params, [:inserted_at], :inserted_at, default_dir: :desc)
  end

  @doc "Open orders older than ten minutes and younger than a day: what reconciliation asks about."
  def stale_open(limit \\ 200) do
    now = DateTime.utc_now()

    Repo.all(
      from(o in BillingOrder,
        where:
          o.status == "open" and not is_nil(o.external_id) and
            o.inserted_at < ^DateTime.add(now, -600) and
            o.inserted_at > ^DateTime.add(now, -2 * 86_400),
        order_by: o.inserted_at,
        limit: ^limit
      )
    )
  end

  defp rate_limit(bucket, account_id, per_minute) do
    case RateLimit.hit(bucket, account_id, per_minute, 60_000) do
      :ok -> :ok
      {:error, :rate_limited} -> {:error, :billing_rate_limited}
    end
  end

  defp cast(id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} -> {:ok, uuid}
      :error -> {:error, :not_found}
    end
  end
end
