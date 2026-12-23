defmodule StabileoBilling.Refunds do
  @moduledoc """
  Refunds staff ask the provider for, so that none is asked twice. The request is written and
  audit-logged under a lock on the transaction before the provider is called, and only then is
  the provider called, outside any database transaction. Its answer settles the request: `sent`,
  `failed` when the provider refused it, or `uncertain` when no answer came (a timeout, a lost
  response, a server error). A request left `requested` by a process that died counts as
  uncertain once older than the provider client's timeout.

  While a request of a transaction is `requested` or `uncertain`, no other refund of it can be
  asked for (a partial unique index makes two impossible). The provider's adjustment for it,
  however it arrives, confirms it; staff who checked the provider and found nothing settle it as
  `not_sent`, with a reason, audit-logged. Credits are never touched here: they move when the
  provider's adjustment is applied.
  """

  import Ecto.Query

  alias StabileoBilling.Audit
  alias StabileoRepo.{Listing, Repo}

  alias StabileoRepo.Schemas.{
    Account,
    BillingAdjustment,
    BillingRefundRequest,
    BillingTransaction
  }

  @stale_s 120

  def request(%Account{} = admin, %BillingTransaction{} = txn, module, request, reason) do
    with {:ok, row} <- open(admin, txn, request, reason) do
      finish(admin, row, module.create_refund(request))
    end
  end

  defp open(admin, txn, request, reason) do
    age_out(txn.id)

    Audit.run(
      admin,
      "billing.refund_request",
      fn -> open_locked(admin, txn, request, reason) end,
      {"billing_transaction", txn.id},
      &%{request_id: &1.id, type: &1.type, amount: &1.amount, reason: reason}
    )
  end

  defp open_locked(admin, txn, request, reason) do
    locked = Repo.one!(from(t in BillingTransaction, where: t.id == ^txn.id, lock: "FOR UPDATE"))

    cond do
      open_request(locked.id) ->
        {:error, :billing_refund_in_flight}

      (problem = does_not_fit(locked, request)) != nil ->
        {:error, {:validation, %{"amount" => [problem]}}}

      true ->
        %BillingRefundRequest{}
        |> BillingRefundRequest.create_changeset(%{
          transaction_id: locked.id,
          admin_id: admin.id,
          provider: locked.provider,
          mode: locked.mode,
          type: Atom.to_string(request.type),
          amount: request.amount,
          reason: reason
        })
        |> Repo.insert()
    end
  end

  defp age_out(transaction_id) do
    cutoff = DateTime.add(DateTime.utc_now(), -@stale_s)

    Repo.update_all(
      from(r in BillingRefundRequest,
        where:
          r.transaction_id == ^transaction_id and r.status == "requested" and
            r.inserted_at < ^cutoff
      ),
      set: [status: "uncertain", error: "no answer recorded", updated_at: DateTime.utc_now()]
    )
  end

  defp open_request(transaction_id) do
    Repo.one(
      from(r in BillingRefundRequest,
        where:
          r.transaction_id == ^transaction_id and
            r.status in ^BillingRefundRequest.open_statuses(),
        limit: 1
      )
    )
  end

  defp does_not_fit(txn, request) do
    pending = pending_amount(txn)
    left = txn.total - txn.refunded_amount - pending

    cond do
      request.type == :full and (txn.refunded_amount > 0 or pending > 0) ->
        "a full refund is not possible once part of the payment was refunded or is being refunded"

      request.type == :partial and request.amount > left ->
        "must be no more than what is left to refund"

      request.type == :partial and request.amount == txn.total ->
        "the whole payment is a full refund"

      true ->
        nil
    end
  end

  defp pending_amount(txn) do
    adjustments =
      Repo.one(
        from(a in BillingAdjustment,
          where:
            a.transaction_id == ^txn.id and a.action == "refund" and
              a.status == "pending_approval",
          select: coalesce(sum(a.amount), 0)
        )
      )

    sent =
      Repo.one(
        from(r in BillingRefundRequest,
          left_join: a in BillingAdjustment,
          on: a.external_id == r.adjustment_external_id and a.transaction_id == r.transaction_id,
          where: r.transaction_id == ^txn.id and r.status == "sent" and is_nil(a.id),
          select: coalesce(sum(coalesce(r.amount, 0)), 0)
        )
      )

    to_int(adjustments) + to_int(sent)
  end

  defp finish(admin, row, {:ok, %{"id" => id} = adjustment}) when is_binary(id) do
    {:ok, _} =
      settle_row(admin, row, %{status: "sent", adjustment_external_id: id, sent_at: now()})

    {:ok, adjustment}
  end

  defp finish(admin, row, {:error, {:http_error, status, body}})
       when status in 400..499 and status not in [408, 429] do
    detail = StabileoBilling.Redact.text(get_in(body, ["error", "detail"]) || "refused", 200)
    {:ok, _} = settle_row(admin, row, %{status: "failed", error: "#{status}: #{detail}"})
    {:error, {:billing_provider_refused, detail}}
  end

  defp finish(admin, row, {:error, {:rate_limited, _seconds}}) do
    {:ok, _} = settle_row(admin, row, %{status: "failed", error: "rate limited"})
    {:error, :billing_rate_limited}
  end

  defp finish(admin, row, other) do
    {:ok, _} =
      settle_row(admin, row, %{status: "uncertain", error: StabileoBilling.Redact.reason(other)})

    {:error, :billing_refund_uncertain}
  end

  defp settle_row(admin, row, attrs) do
    Audit.run(
      admin,
      "billing.refund_result",
      fn -> row.id |> locked() |> record_result(attrs) end,
      {"billing_refund_request", row.id},
      &%{status: &1.status, adjustment: &1.adjustment_external_id, error: &1.error}
    )
  end

  defp locked(id),
    do: Repo.one(from(r in BillingRefundRequest, where: r.id == ^id, lock: "FOR UPDATE"))

  defp record_result(%BillingRefundRequest{status: "confirmed"} = current, _attrs),
    do: {:ok, current}

  defp record_result(current, attrs),
    do: current |> BillingRefundRequest.status_changeset(attrs) |> Repo.update()

  @doc """
  Call inside the transaction that records a refund adjustment, with the transaction row locked:
  the request it answers becomes `confirmed`. A request is matched by the adjustment's id, or,
  when its answer was lost, by being the transaction's open or sent request of the same type and
  amount.
  """
  def confirm(%BillingTransaction{id: txn_id}, %BillingAdjustment{action: "refund"} = adj) do
    by_id =
      Repo.one(
        from(r in BillingRefundRequest,
          where: r.transaction_id == ^txn_id and r.adjustment_external_id == ^adj.external_id
        )
      )

    request = by_id || lost_answer(txn_id, adj)

    if request && request.status != "confirmed" do
      request
      |> BillingRefundRequest.status_changeset(%{
        status: "confirmed",
        adjustment_external_id: adj.external_id,
        settled_at: now()
      })
      |> Repo.update!()
    end

    :ok
  end

  def confirm(_txn, _adj), do: :ok

  defp lost_answer(txn_id, adj) do
    from(r in BillingRefundRequest,
      where:
        r.transaction_id == ^txn_id and r.status in ["requested", "uncertain", "sent"] and
          is_nil(r.adjustment_external_id) and r.type == ^adj.type,
      order_by: [asc: r.inserted_at],
      limit: 1
    )
    |> same_amount(adj)
    |> Repo.one()
  end

  defp same_amount(query, %{type: "full"}), do: where(query, [r], is_nil(r.amount))
  defp same_amount(query, %{amount: amount}), do: where(query, [r], r.amount == ^amount)

  @doc "Staff who checked the provider and found no refund settle an open request as not sent."
  def settle(%Account{} = admin, id, params) do
    with {:ok, reason} <- StabileoBilling.Catalog.reason(params),
         {:ok, uuid} <- cast(id) do
      Audit.run(
        admin,
        "billing.refund_settle",
        fn -> uuid |> locked() |> not_sent(admin, reason) end,
        {"billing_refund_request", uuid},
        &%{status: &1.status, reason: reason}
      )
    end
  end

  defp not_sent(nil, _admin, _reason), do: {:error, :not_found}

  defp not_sent(%BillingRefundRequest{status: status} = row, admin, reason)
       when status in ["requested", "uncertain"] do
    row
    |> BillingRefundRequest.status_changeset(%{
      status: "not_sent",
      settled_at: now(),
      settled_by_id: admin.id,
      settle_note: reason
    })
    |> Repo.update()
  end

  defp not_sent(_row, _admin, _reason),
    do: {:error, {:validation, %{"status" => ["is not open"]}}}

  def list(params) do
    from(r in BillingRefundRequest, preload: [:admin, :settled_by, :transaction])
    |> where([r], r.mode == ^(params["mode"] || StabileoBilling.mode()))
    |> then(fn q ->
      if params["status"] in BillingRefundRequest.statuses(),
        do: where(q, [r], r.status == ^params["status"]),
        else: q
    end)
    |> Listing.paginate(params, [:inserted_at], :inserted_at, default_dir: :desc)
  end

  defp cast(id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} -> {:ok, uuid}
      :error -> {:error, :not_found}
    end
  end

  defp to_int(%Decimal{} = d), do: Decimal.to_integer(d)
  defp to_int(n) when is_integer(n), do: n
  defp to_int(nil), do: 0

  defp now, do: DateTime.utc_now()
end
