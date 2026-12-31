defmodule StabileoAi.Payments do
  @moduledoc """
  Buying AI balance. A payment row is written before the person leaves for the
  payment source's page; `settle/1` then asks the source for the checkout's
  state and adds the balance once, whoever calls it: the source's notification,
  the browser coming back, or the background check.

  It sells nothing while plans are on sale: top-ups are then sold by `StabileoBilling`, which asks
  for a plan whose included credits ran out. What was already bought still settles and reverses.
  """

  import Ecto.Query

  require Logger

  alias StabileoAi.Ledger
  alias StabileoAi.Payments.Stripe
  alias StabileoRepo.{AccountLock, Features, Listing, Repo}
  alias StabileoRepo.Schemas.{Account, AiLedgerEntry, AiPayment}

  @sources %{"stripe" => Stripe}
  @amounts_cents [500, 1_000, 2_000, 5_000]
  @micros_per_cent 10_000
  @starts_per_minute 10
  # The panel asks every 3 s while a payment is open: 20 a minute.
  @refreshes_per_minute 40

  def amounts_cents, do: @amounts_cents

  @doc "On when the service and purchases are switched on and the deployment's source has its keys."
  def available? do
    StabileoAi.enabled?() and sold_here?() and source() != nil
  end

  defp sold_here?, do: Features.ai_purchases_enabled?() and not Features.billing_enabled?()

  def source_name do
    name = Application.get_env(:stabileo_ai, :payments, [])[:source]
    if is_binary(name) and Map.has_key?(@sources, name), do: name
  end

  defp source do
    with name when is_binary(name) <- source_name(),
         module = Map.fetch!(@sources, name),
         true <- module.configured?() do
      module
    else
      _ -> nil
    end
  end

  def list(account_id, params) do
    from(p in AiPayment, where: p.account_id == ^account_id)
    |> Listing.paginate(params, [:inserted_at], :inserted_at, default_dir: :desc)
  end

  @doc "Starts a checkout. Answers the payment and the address to send the browser to."
  def start(%Account{} = account, params, return_url) do
    with :ok <- purchasable(),
         :ok <- rate_limit(:ai_purchase_starts, account.id, @starts_per_minute),
         {:ok, cents} <- amount(params["amount_cents"]),
         {:ok, payment} <- insert(account.id, cents) do
      open_checkout(account, payment, return_url)
    end
  end

  defp open_checkout(account, payment, return_url) do
    checkout = %{
      payment_id: payment.id,
      amount_cents: payment.amount_cents,
      email: account.email,
      success_url: return_url <> "?payment=" <> payment.id,
      cancel_url: return_url <> "?payment=" <> payment.id <> "&cancelled=1"
    }

    case source().create_checkout(checkout) do
      {:ok, %{external_id: external_id, url: url}} ->
        with {:ok, payment} <- save(payment, %{status: "pending", external_id: external_id}),
             do: {:ok, payment, url}

      {:error, reason} ->
        Logger.error("AI payment #{payment.id}: checkout not created: #{inspect(reason)}")
        save(payment, %{status: "failed"})
        {:error, :ai_payment_source_error}
    end
  end

  def refresh(%Account{id: account_id}, id) do
    with :ok <- enabled(),
         :ok <- rate_limit(:ai_purchase_refreshes, account_id, @refreshes_per_minute),
         {:ok, uuid} <- Ecto.UUID.cast(id),
         %AiPayment{} = payment <- Repo.get_by(AiPayment, id: uuid, account_id: account_id) do
      case settle(payment.id) do
        {:ok, settled} -> {:ok, settled}
        {:error, _reason} -> {:ok, Repo.get!(AiPayment, payment.id)}
      end
    else
      {:error, :ai_service_disabled} -> {:error, :ai_service_disabled}
      {:error, :ai_rate_limited} -> {:error, :ai_rate_limited}
      _ -> {:error, :not_found}
    end
  end

  @doc """
  Brings a payment in line with what its source says. The source is asked with
  no lock held; its answer is then applied under a lock on the payment's row,
  only while the payment is still pending, so this may run any number of times,
  at once, for one checkout.
  """
  def settle(payment_id) do
    with %AiPayment{} = payment <- Repo.get(AiPayment, payment_id),
         {:ok, state} <- checkout_state(payment) do
      Repo.transaction(fn -> apply_locked(payment_id, state) end)
    else
      nil -> {:error, :not_found}
      {:settled, payment} -> {:ok, payment}
      {:error, reason} -> {:error, reason}
    end
  end

  defp apply_locked(payment_id, state) do
    lock_account(payment_id)
    locked = Repo.one!(from(p in AiPayment, where: p.id == ^payment_id, lock: "FOR UPDATE"))

    case apply_state(locked, state) do
      {:ok, payment} -> payment
      {:error, reason} -> Repo.rollback(reason)
    end
  end

  defp checkout_state(%AiPayment{status: "pending", external_id: external_id} = payment)
       when is_binary(external_id) do
    with {:ok, module} <- module_for(payment.source), do: module.fetch_checkout(external_id)
  end

  defp checkout_state(%AiPayment{} = payment), do: {:settled, payment}

  defp apply_state(%AiPayment{status: status} = payment, _state) when status != "pending",
    do: {:ok, payment}

  defp apply_state(payment, %{status: :paid} = state) do
    if state.amount_cents == payment.amount_cents and state.currency == payment.currency do
      paid(payment, state)
    else
      Logger.error(
        "AI payment #{payment.id}: paid #{inspect(state.amount_cents)} #{inspect(state.currency)}, expected #{payment.amount_cents} #{payment.currency}"
      )

      {:error, :amount_mismatch}
    end
  end

  defp apply_state(payment, %{status: :expired}), do: save(payment, %{status: "expired"})
  defp apply_state(payment, %{status: :pending}), do: {:ok, payment}

  defp paid(payment, state) do
    attrs = %{
      status: "paid",
      paid_at: DateTime.utc_now(),
      external_payment_id: state.external_payment_id
    }

    entry = %{source: payment.source, external_id: payment.external_id}

    with {:ok, payment} <- save(payment, attrs),
         {:ok, _entry, _balance} <-
           payment.account_id
           |> Ledger.lock()
           |> Ledger.post("purchase", payment.amount_cents * @micros_per_cent, entry) do
      {:ok, payment}
    end
  end

  @doc """
  Applies a notification from a payment source. `{:error, :not_ready}` means it
  refers to a payment not settled yet, and should be delivered again.
  """
  def notify(source_name, raw_body, headers) do
    with {:ok, module} <- module_for(source_name),
         {:ok, notification} <- module.parse_notification(raw_body, headers) do
      handle(source_name, notification)
    end
  end

  defp handle(_source, :ignored), do: :ok

  defp handle(source, {:checkout, external_id}) do
    case Repo.get_by(AiPayment, source: source, external_id: external_id) do
      nil -> {:error, :not_ready}
      payment -> with {:ok, _payment} <- settle(payment.id), do: :ok
    end
  end

  defp handle(source, {kind, reversal}) when kind in [:refund, :dispute] do
    case Repo.get_by(AiPayment, source: source, external_payment_id: reversal.external_payment_id) do
      nil -> {:error, :not_ready}
      payment -> with {:ok, _payment} <- reverse(payment.id, kind, reversal), do: :ok
    end
  end

  defp reverse(payment_id, kind, reversal) do
    Repo.transaction(fn ->
      lock_account(payment_id)
      payment = Repo.one!(from(p in AiPayment, where: p.id == ^payment_id, lock: "FOR UPDATE"))

      case take_back(payment, kind, reversal) do
        {:ok, payment} -> payment
        {:error, reason} -> Repo.rollback(reason)
      end
    end)
  end

  # The account before the payment, as an erasure takes them. Money that moved is recorded even for a
  # restricted account.
  defp lock_account(payment_id) do
    case Repo.get(AiPayment, payment_id) do
      nil -> Repo.rollback(:not_found)
      payment -> AccountLock.share(payment.account_id)
    end
  end

  defp reversed?(source, external_id) do
    Repo.exists?(
      from(e in AiLedgerEntry,
        where: e.source == ^source and e.external_id == ^external_id and e.kind == "refund"
      )
    )
  end

  defp take_back(payment, kind, reversal) do
    cents = min(reversal.amount_cents, payment.amount_cents - payment.refunded_cents)

    if cents <= 0 or reversed?(payment.source, reversal.external_id) do
      {:ok, payment}
    else
      refunded = payment.refunded_cents + cents
      attrs = %{status: reversed_status(payment, kind, refunded), refunded_cents: refunded}
      entry = %{source: payment.source, external_id: reversal.external_id}

      with {:ok, payment} <- save(payment, attrs),
           {:ok, _entry, _balance} <-
             payment.account_id
             |> Ledger.lock()
             |> Ledger.post("refund", -cents * @micros_per_cent, entry) do
        {:ok, payment}
      end
    end
  end

  defp reversed_status(_payment, :dispute, _refunded), do: "disputed"

  defp reversed_status(payment, :refund, refunded) do
    if refunded >= payment.amount_cents, do: "refunded", else: payment.status
  end

  @doc "Payments left pending between ten minutes and three days ago: what the background check settles."
  def stale_pending do
    now = DateTime.utc_now()

    Repo.all(
      from(p in AiPayment,
        where:
          p.status == "pending" and not is_nil(p.external_id) and
            p.inserted_at < ^DateTime.add(now, -600) and
            p.inserted_at > ^DateTime.add(now, -3 * 86_400),
        order_by: p.inserted_at,
        select: p.id
      )
    )
  end

  defp module_for(name) do
    case Map.fetch(@sources, name) do
      {:ok, module} -> {:ok, module}
      :error -> {:error, :not_found}
    end
  end

  defp enabled, do: if(StabileoAi.enabled?(), do: :ok, else: {:error, :ai_service_disabled})

  defp rate_limit(bucket, account_id, per_minute) do
    case StabileoUtils.RateLimit.hit(bucket, account_id, per_minute, 60_000) do
      :ok -> :ok
      {:error, :rate_limited} -> {:error, :ai_rate_limited}
    end
  end

  defp purchasable do
    cond do
      not StabileoAi.enabled?() -> {:error, :ai_service_disabled}
      not sold_here?() -> {:error, :ai_purchases_disabled}
      source() == nil -> {:error, :ai_payment_source_unavailable}
      true -> :ok
    end
  end

  defp amount(cents) when cents in @amounts_cents, do: {:ok, cents}

  defp amount(_cents) do
    offered = Enum.map_join(@amounts_cents, ", ", &Integer.to_string/1)
    {:error, {:validation, %{"amount_cents" => ["must be one of #{offered}"]}}}
  end

  defp insert(account_id, cents) do
    Repo.transaction(fn ->
      AccountLock.share!(account_id)

      case insert_locked(account_id, cents) do
        {:ok, payment} -> payment
        {:error, reason} -> Repo.rollback(reason)
      end
    end)
  end

  defp insert_locked(account_id, cents) do
    %AiPayment{}
    |> AiPayment.start_changeset(%{
      account_id: account_id,
      source: source_name(),
      amount_cents: cents,
      currency: "usd"
    })
    |> Repo.insert()
  end

  defp save(payment, attrs), do: payment |> AiPayment.update_changeset(attrs) |> Repo.update()
end
