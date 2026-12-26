defmodule StabileoBilling.Events do
  @moduledoc """
  Provider notifications. Each is verified over the raw body, then stored once by its event id
  together with the job that will apply it (`StabileoBilling.Workers.ProcessEvent`), in one
  transaction: the provider is answered 200 only once both are committed, and nothing that could
  be slow (applying, asking the provider again) runs before that answer. A notification that could
  not be stored is never answered 200, so the provider sends it again. The job applies the event in
  its own transaction, at most once however many deliveries or jobs reach it, and retries it until
  the entity it needs is known. Delivery order is not trusted: an older snapshot never overwrites a
  newer one, and an adjustment before its transaction waits for it.

  `deliver/3` stores and applies at once, for the simulator's in-process deliveries and for events
  reconciliation reads back, which already run away from any provider's request.
  """

  import Ecto.Query

  require Logger

  alias StabileoBilling.{Fulfillment, Issues}
  alias StabileoBilling.Paddle.Payload
  alias StabileoBilling.Workers.ProcessEvent
  alias StabileoRepo.{Listing, Repo}
  alias StabileoRepo.Schemas.BillingEvent

  @max_attempts 12

  def max_attempts, do: @max_attempts

  @doc """
  A provider's notification, as its webhook receives it: `{:ok, :queued}` once it and its job are
  stored, `{:ok, :duplicate}` when it was already applied, or `{:error, :invalid_signature |
  :invalid_payload | :not_configured | :not_stored}`.
  """
  def receive_notification(provider_name, raw_body, headers) do
    with {:ok, module, event} <- verified(provider_name, raw_body, headers),
         do: store_and_enqueue(event, module)
  end

  @doc "Stores and applies at once: `{:ok, :processed | :ignored | :duplicate | :queued}`."
  def deliver(provider_name, raw_body, headers) do
    with {:ok, module, event} <- verified(provider_name, raw_body, headers),
         do: event |> store(module) |> handle()
  end

  defp verified(provider_name, raw_body, headers) do
    with {:ok, module} <- StabileoBilling.module_for(provider_name),
         true <- module.configured?() || {:error, :not_configured},
         {:ok, event} <- module.parse_event(raw_body, headers),
         do: {:ok, module, event}
  end

  defp store_and_enqueue(event, module) do
    Repo.transaction(fn ->
      :ok = StabileoBilling.Faults.check(:event_store)
      row = store(event, module)

      if row.status in ["processed", "ignored"] do
        :duplicate
      else
        {:ok, _job} = ProcessEvent.enqueue_now(row.id)
        :queued
      end
    end)
  rescue
    exception ->
      Logger.error(
        "billing notification not stored: #{StabileoBilling.Redact.text(Exception.message(exception))}"
      )

      {:error, :not_stored}
  end

  @doc """
  An event read back from the provider's event log, as reconciliation finds it: stored and applied
  like a notification, and a no-op when the notification already came.
  """
  def ingest(module, %{} = raw) do
    with {:ok, event} <- Payload.event(raw),
         :ok <- StabileoBilling.Faults.check(:event_store),
         do: event |> store(module) |> handle()
  end

  defp store(event, module) do
    {:ok, row} =
      %BillingEvent{}
      |> BillingEvent.changeset(%{
        provider: module.name(),
        mode: module.mode(),
        external_id: event.id,
        event_type: event.type,
        occurred_at: event.occurred_at,
        payload: event.data
      })
      |> Repo.insert(
        on_conflict: [inc: [deliveries: 1]],
        conflict_target: [:provider, :mode, :external_id],
        returning: true
      )

    row
  end

  defp handle(%BillingEvent{status: status}) when status in ["processed", "ignored"],
    do: {:ok, :duplicate}

  defp handle(%BillingEvent{} = row) do
    case process(row.id) do
      {:ok, status} -> {:ok, status}
      {:error, _reason} -> {:ok, :queued}
    end
  end

  @doc "Applies a stored event once; any number of calls, at once or again, apply it at most once."
  def process(id) do
    result =
      case Repo.transaction(fn -> apply_locked(id) end) do
        {:error, {:incomplete, _fields}} = incomplete -> refetched(id, incomplete)
        other -> other
      end

    case result do
      {:ok, "ignored"} ->
        {:ok, :ignored}

      {:ok, _processed} ->
        {:ok, :processed}

      {:error, reason} ->
        failed(id, reason)
        {:error, reason}
    end
  rescue
    exception ->
      failed(
        id,
        {:exception, exception.__struct__,
         StabileoBilling.Redact.text(Exception.message(exception), 200)}
      )

      {:error, :exception}
  end

  defp refetched(id, incomplete) do
    row = Repo.get!(BillingEvent, id)

    with "transaction." <> _ <- row.event_type,
         {:ok, module} <- StabileoBilling.module_for(row.provider),
         {:ok, fresh} <- module.get_transaction(row.payload["id"]),
         true <- fresh != row.payload do
      row |> Ecto.Changeset.change(payload: fresh) |> Repo.update!()
      Repo.transaction(fn -> apply_locked(id) end)
    else
      _ -> incomplete
    end
  end

  defp apply_locked(id) do
    row = Repo.one!(from(e in BillingEvent, where: e.id == ^id, lock: "FOR UPDATE"))
    if row.status in ["processed", "ignored"], do: row.status, else: apply_row(row)
  end

  defp apply_row(row) do
    case dispatch(row) do
      {:ok, :ignored} ->
        mark!(row, "ignored")

      {:ok, :erased} ->
        row |> Ecto.Changeset.change(payload: redacted()) |> mark!("ignored")

      {:ok, %{account_id: nil}} ->
        row |> Ecto.Changeset.change(payload: redacted()) |> mark!("processed")

      {:ok, _} ->
        mark!(row, "processed")

      {:error, reason} ->
        Repo.rollback(reason)
    end
  end

  defp redacted, do: StabileoBilling.Erasure.redacted_payload()

  defp mark!(%BillingEvent{} = row, status), do: row |> Ecto.Changeset.change() |> mark!(status)

  defp mark!(%Ecto.Changeset{data: row} = changeset, status) do
    changeset
    |> Ecto.Changeset.change(
      status: status,
      processed_at: DateTime.utc_now(),
      attempts: row.attempts + 1
    )
    |> Repo.update!()

    status
  end

  defp failed(id, reason) do
    {1, [row]} =
      Repo.update_all(
        from(e in BillingEvent, where: e.id == ^id, select: e),
        inc: [attempts: 1],
        set: [
          status: "failed",
          last_error: StabileoBilling.Redact.reason(reason, 500),
          updated_at: DateTime.utc_now()
        ]
      )

    if row.attempts >= @max_attempts do
      {kind, context} = diagnosis(row, reason)

      Issues.open(
        row.provider,
        row.mode,
        kind,
        "event",
        row.external_id,
        nil,
        Map.merge(
          %{event_type: row.event_type, error: row.last_error, attempts: row.attempts},
          context
        )
      )
    else
      {:ok, _job} = ProcessEvent.enqueue(row.id, row.attempts)
    end

    :ok
  end

  defp diagnosis(%BillingEvent{event_type: "transaction." <> _} = row, :not_ready) do
    case Payload.transaction(row.payload) do
      {:ok, txn} ->
        known = Fulfillment.known(row.provider, row.mode, txn)
        unmatched? = not Enum.any?(Map.values(known))

        {if(unmatched?, do: "unmatched_event", else: "event_failed"),
         %{
           transaction_id: txn.external_id,
           status: txn.status,
           waiting_for: if(unmatched?, do: "owner", else: "subscription"),
           known: known,
           recovery:
             if(unmatched?,
               do:
                 "Nothing was credited. If the purchase is a Stabileo account's, link its provider customer and retry the event; a simulator or outside purchase is closed as ignored.",
               else:
                 "Nothing was credited. Retry the event once the subscription is known, or reconcile; the retry applies it at most once."
             )
         }}

      _ ->
        {"event_failed", %{waiting_for: "payload"}}
    end
  end

  defp diagnosis(_row, {:incomplete, fields}),
    do:
      {"incomplete_transaction",
       %{
         missing: Enum.map(List.wrap(fields), &to_string/1),
         recovery:
           "Nothing was credited. Retry once the provider has the missing fields; a completed transaction it cannot complete goes to review."
       }}

  defp diagnosis(_row, :not_ready),
    do:
      {"event_failed",
       %{waiting_for: "entity", recovery: "Nothing was credited. Retry the event or reconcile."}}

  defp diagnosis(_row, _reason),
    do:
      {"event_failed",
       %{recovery: "Nothing was credited. Read the error, fix its cause, then retry the event."}}

  @doc """
  Staff apply a stored event once more, whatever its attempts. The request is audit-logged before
  the event is applied, in its own transaction, because applying may roll back; applying is
  idempotent, so a retry of an applied event changes nothing.
  """
  def retry(admin, id) do
    with {:ok, uuid} <- cast(id),
         %BillingEvent{} = row <- Repo.get(BillingEvent, uuid) || {:error, :not_found},
         {:ok, _} <-
           StabileoBilling.Audit.run(
             admin,
             "billing.event_retry",
             fn -> {:ok, row} end,
             {"billing_event", row.id},
             %{event_type: row.event_type, status: row.status, attempts: row.attempts}
           ) do
      result = process(row.id)
      {:ok, %{event: Repo.get!(BillingEvent, row.id), result: result}}
    end
  end

  defp cast(id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} -> {:ok, uuid}
      :error -> {:error, :not_found}
    end
  end

  defp dispatch(%BillingEvent{event_type: "transaction." <> _} = row) do
    with {:ok, txn} <- Payload.transaction(row.payload),
         do: Fulfillment.apply_transaction(row.provider, row.mode, txn)
  end

  defp dispatch(%BillingEvent{event_type: "subscription." <> _} = row) do
    with {:ok, sub} <- Payload.subscription(row.payload),
         do: Fulfillment.apply_subscription(row.provider, row.mode, sub)
  end

  defp dispatch(%BillingEvent{event_type: "adjustment." <> _} = row) do
    with {:ok, adj} <- Payload.adjustment(row.payload),
         do: Fulfillment.apply_adjustment(row.provider, row.mode, adj)
  end

  defp dispatch(_row), do: {:ok, :ignored}

  def list(params) do
    from(e in BillingEvent, select: %{e | payload: nil})
    |> where([e], e.mode == ^(params["mode"] || StabileoBilling.mode()))
    |> filter(:status, params["status"])
    |> filter(:event_type, params["event_type"])
    |> Listing.paginate(params, [:inserted_at, :occurred_at], :inserted_at, default_dir: :desc)
  end

  defp filter(query, _field, value) when value in [nil, ""], do: query
  defp filter(query, :status, value), do: where(query, [e], e.status == ^value)
  defp filter(query, :event_type, value), do: where(query, [e], e.event_type == ^value)

  @doc "Stored events not applied yet: still retrying, and out of retries (each has an issue)."
  def backlog(provider, mode) do
    {waiting, given_up} =
      Repo.one(
        from(e in BillingEvent,
          where:
            e.provider == ^provider and e.mode == ^mode and e.status in ["received", "failed"],
          select:
            {filter(count(e.id), e.attempts < ^@max_attempts),
             filter(count(e.id), e.attempts >= ^@max_attempts)}
        )
      )

    %{events_waiting: waiting, events_given_up: given_up}
  end

  @doc "Events received but not applied, older than a minute: what reconciliation retries."
  def stuck(limit \\ 200) do
    cutoff = DateTime.add(DateTime.utc_now(), -60)

    Repo.all(
      from(e in BillingEvent,
        where:
          e.status in ["received", "failed"] and e.attempts < @max_attempts and
            e.inserted_at < ^cutoff,
        order_by: e.inserted_at,
        limit: ^limit,
        select: e.id
      )
    )
  end

  def log_rejected(provider, reason),
    do: Logger.warning("#{provider} notification rejected: #{reason}")
end
