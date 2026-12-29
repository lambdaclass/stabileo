defmodule StabileoBilling.Account do
  @moduledoc """
  What a signed-in person sees and does about their plan: the summary, cancelling at the end of the
  period, taking a cancellation back, changing plan, the payment method, the provider's portal and
  receipts. Every change is asked of the provider first, and its answer applied as a notification
  would be, so the page never shows a state the provider does not have.
  """

  import Ecto.Query

  alias StabileoAi.Ledger
  alias StabileoBilling.{Catalog, Checkout, Customers, Fulfillment, Sales}
  alias StabileoBilling.Paddle.Payload
  alias StabileoRepo.{Listing, Repo}
  alias StabileoRepo.Schemas.{Account, BillingSubscription, BillingTransaction}

  def summary(%Account{id: account_id} = account) do
    mode = StabileoBilling.mode()
    subscription = Checkout.live_subscription(account_id, mode)

    %{
      mode: mode,
      sandbox: mode == "test",
      provider: StabileoBilling.provider_name(),
      plan: plan(subscription),
      subscription: subscription,
      credits: Ledger.credits(account_id, mode),
      live_credits: if(mode == "test", do: Ledger.credits(account_id, "live")),
      entitlements: entitlements(subscription),
      top_up: StabileoBilling.Eligibility.top_up(account_id, mode),
      can_buy: Sales.allowed(account, mode) == :ok
    }
  end

  defp plan(%BillingSubscription{price: %{product: product}}), do: product.key
  defp plan(_subscription), do: "free"

  defp entitlements(%BillingSubscription{price: %{product: product}}), do: product.entitlements

  defp entitlements(_subscription) do
    case Enum.find(Catalog.offer(), &(&1.product.key == "free")) do
      %{product: product} -> product.entitlements
      nil -> %{}
    end
  end

  def cancel(account),
    do: on_subscription(account, & &1.cancel_subscription(&2, :next_billing_period))

  def reactivate(account) do
    on_subscription(account, fn provider, sub ->
      provider.remove_scheduled_change(sub)
    end)
  end

  def change_plan(%Account{} = account, params) do
    with {:ok, price} <- Catalog.get_price(params["price_id"]),
         true <-
           (price.product.kind == "plan" and price.is_active) ||
             {:error, {:validation, %{"price_id" => ["is not a plan on sale"]}}},
         {:ok, provider} <- StabileoBilling.fetch_provider(),
         :ok <- Sales.allowed(account, provider.mode()),
         {:ok, external} <- Catalog.verified_price(price, provider) do
      on_subscription(account, & &1.change_subscription_price(&2, external))
    end
  end

  def payment_method(%Account{} = account) do
    with {:ok, provider} <- StabileoBilling.fetch_provider(),
         %BillingSubscription{} = sub <-
           Checkout.live_subscription(account.id, provider.mode()) ||
             {:error, :billing_no_subscription},
         {:ok, checkout} <- provider.payment_method_transaction(sub.external_id) do
      {:ok, Map.merge(checkout, provider.client_config())}
    end
  end

  def portal(%Account{} = account) do
    with {:ok, provider} <- StabileoBilling.fetch_provider(),
         %{} = customer <- Customers.get(account.id, provider) || {:error, :billing_no_customer} do
      subs =
        Repo.all(
          from(s in BillingSubscription,
            where:
              s.account_id == ^account.id and s.provider == ^provider.name() and
                s.mode == ^provider.mode(),
            order_by: [desc: s.inserted_at],
            limit: 25,
            select: s.external_id
          )
        )

      provider.portal_url(customer.external_id, subs)
    end
  end

  def receipt(%Account{id: account_id}, id) do
    with {:ok, uuid} <- Ecto.UUID.cast(id) |> ok_or_not_found(),
         %BillingTransaction{} = txn <-
           Repo.get_by(BillingTransaction, id: uuid, account_id: account_id) ||
             {:error, :not_found},
         true <- txn.status == "completed" || {:error, :billing_no_receipt},
         {:ok, module} <- StabileoBilling.module_for(txn.provider) do
      module.invoice_url(txn.external_id)
    end
  end

  def transactions(account_id, params) do
    from(t in BillingTransaction,
      where: t.account_id == ^account_id and t.mode == ^StabileoBilling.mode(),
      preload: [price: :product]
    )
    |> Listing.paginate(params, [:inserted_at, :billed_at], :inserted_at, default_dir: :desc)
  end

  defp on_subscription(%Account{} = account, fun) do
    with {:ok, provider} <- StabileoBilling.fetch_provider(),
         %BillingSubscription{} = sub <-
           Checkout.live_subscription(account.id, provider.mode()) ||
             {:error, :billing_no_subscription},
         {:ok, raw} <- fun.(provider, sub.external_id) |> provider_result(),
         {:ok, snapshot} <- Payload.subscription(raw),
         {:ok, applied} <-
           Repo.transaction(fn ->
             Fulfillment.apply_subscription(provider.name(), provider.mode(), snapshot)
           end) do
      case applied do
        {:ok, :erased} -> {:error, :account_unavailable}
        {:ok, saved} -> {:ok, Repo.preload(saved, [price: :product], force: true)}
        {:error, _reason} -> {:error, :billing_provider_error}
      end
    end
  end

  defp provider_result({:ok, raw}), do: {:ok, raw}

  defp provider_result({:error, {:http_error, status, body}}) when status in 400..499,
    do: {:error, {:billing_provider_refused, get_in(body, ["error", "detail"]) || "refused"}}

  defp provider_result({:error, _reason}), do: {:error, :billing_provider_error}

  defp ok_or_not_found({:ok, uuid}), do: {:ok, uuid}
  defp ok_or_not_found(:error), do: {:error, :not_found}
end
