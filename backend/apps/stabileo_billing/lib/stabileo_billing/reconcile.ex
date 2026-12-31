defmodule StabileoBilling.Reconcile do
  @moduledoc """
  Brings Stabileo in line with the provider for what notifications missed, in steps that each
  resume where the last run stopped (`billing_sync_cursors`):

  1. **Events.** The provider's own event log (Paddle keeps 90 days), read oldest first after the
     last event applied, and fed to the same store and fulfilment as a notification. This recovers
     transactions, subscription changes, refunds, chargebacks and their reversals alike.
  2. **Transactions.** Every transaction updated since a watermark, page by page, for whatever is
     older than the event log or was never notified; a completed one that granted nothing is applied.
  3. **Subscriptions.** Each live subscription is read again and its state applied.

  A step that fails twice in a row without moving forward raises `reconciliation_stalled` for staff,
  as does a run that breaks or a provider that is not configured while billing is on. The issue
  closes itself once the step completes.

  A step moves its cursor only over what was recorded: an event is recorded once it is stored (a
  stored event is retried until applied) or, if unreadable, raised as an issue; a failure to store
  one stops the run before it. A transaction that could not be applied is raised as an issue and
  keeps the watermark from passing it. A step is complete only when the provider said there was
  nothing more. A run that hits the page cap, an error or a rate limit stops there and is
  not taken as complete; a rate limit also records when to try again. Everything goes through
  `StabileoBilling.Events` and `StabileoBilling.Fulfillment`, so running it again, or alongside a
  notification, changes no balance twice.
  """

  import Ecto.Query

  require Logger

  alias StabileoBilling.{Checkout, Events, Fulfillment, Issues}
  alias StabileoBilling.Paddle.Payload
  alias StabileoRepo.{Features, Repo}
  alias StabileoRepo.Schemas.{BillingSubscription, BillingSyncCursor, BillingTransaction}

  @event_page 200
  @default_pages 50
  @first_lookback_s 30 * 86_400
  @overlap_s 300

  @stalled "reconciliation_stalled"

  def run(opts \\ []) do
    case StabileoBilling.provider() do
      nil -> {:ok, unconfigured()}
      provider -> run_reported(provider, opts)
    end
  end

  defp unconfigured do
    if Features.billing_enabled?() do
      Issues.open(
        StabileoBilling.provider_name() || "none",
        StabileoBilling.mode(),
        @stalled,
        "reconciliation",
        "provider",
        nil,
        %{error: "billing is on and its provider is not configured"}
      )
    end

    %{skipped: true}
  end

  defp run_reported(provider, opts) do
    result = run(provider, opts)
    recovered(provider, "run")
    recovered(provider, "provider")
    result
  rescue
    exception ->
      raise_stalled(provider, "run", Exception.message(exception))
      reraise exception, __STACKTRACE__
  end

  defp raise_stalled(provider, step, error) do
    Issues.open(provider.name(), provider.mode(), @stalled, "reconciliation", step, nil, %{
      error: StabileoBilling.Redact.text(error, 500)
    })
  end

  defp recovered(provider, step),
    do: Issues.clear(provider.name(), provider.mode(), @stalled, step)

  def run(provider, opts) when is_atom(provider) do
    pages = Keyword.get(opts, :max_pages, @default_pages)
    events_applied = Enum.count(Events.stuck(), &match?({:ok, _}, Events.process(&1)))
    Enum.each(Checkout.stale_open(), &Checkout.sync/1)

    {:ok,
     %{
       events_applied: events_applied,
       events: replay_events(provider, pages),
       transactions:
         sweep_transactions(provider, pages, Keyword.get(opts, :lookback_s, @first_lookback_s)),
       subscriptions_checked: subscriptions(provider)
     }
     |> Map.merge(Events.backlog(provider.name(), provider.mode()))}
  end

  @doc "Where each step stands, for the admin and the report."
  def cursors(provider) do
    Repo.all(
      from(c in BillingSyncCursor,
        where: c.provider == ^provider.name() and c.mode == ^provider.mode()
      )
    )
  end

  defp replay_events(provider, pages) do
    cursor = cursor(provider, "events")

    if waiting?(cursor) do
      %{waiting_until: cursor.retry_after, complete: false}
    else
      read_events(provider, cursor, pages, 0, 0)
    end
  end

  defp read_events(_provider, cursor, 0, read, applied),
    do: finish(cursor, %{read: read, applied: applied, complete: false})

  defp read_events(provider, cursor, left, read, applied) do
    case provider.list_events(cursor.cursor, @event_page) do
      {:ok, %{events: [], has_more: true}} ->
        stalled(provider, cursor, :cursor_not_advancing, %{read: read, applied: applied})

      {:ok, %{events: events, has_more: more}} ->
        {recorded, newly, stopped} = record_events(provider, events)

        page_done(
          provider,
          cursor,
          left,
          recorded,
          more,
          stopped,
          read + length(recorded),
          applied + newly
        )

      {:error, reason} ->
        stalled(provider, cursor, reason, %{read: read, applied: applied})
    end
  end

  defp page_done(provider, cursor, left, recorded, more, stopped, read, applied) do
    if stopped,
      do: warn_if_stuck(provider, cursor, StabileoBilling.Redact.reason(stopped), recorded == [])

    last = recorded |> List.last() |> then(&(&1 && &1["event_id"])) || cursor.cursor

    if more and is_nil(stopped) and last == cursor.cursor,
      do: stalled(provider, cursor, :cursor_not_advancing, %{read: read, applied: applied}),
      else: page_saved(provider, cursor, left, {more, stopped, last}, read, applied)
  end

  defp page_saved(provider, cursor, left, {more, stopped, last}, read, applied) do
    cursor =
      save(cursor, %{
        cursor: last,
        pages: cursor.pages + 1,
        complete: is_nil(stopped) and not more,
        last_error: stopped && StabileoBilling.Redact.reason(stopped, 500),
        retry_after: nil
      })

    cond do
      stopped ->
        finish(cursor, %{
          read: read,
          applied: applied,
          complete: false,
          error: StabileoBilling.Redact.reason(stopped)
        })

      more ->
        read_events(provider, cursor, left - 1, read, applied)

      true ->
        recovered(provider, cursor.resource)
        finish(cursor, %{read: read, applied: applied, complete: true})
    end
  end

  defp warn_if_stuck(provider, %{last_error: previous} = cursor, error, no_progress?) do
    if previous && no_progress?, do: raise_stalled(provider, cursor.resource, error)
  end

  defp record_events(provider, events) do
    Enum.reduce_while(events, {[], 0, nil}, fn raw, {done, applied, nil} ->
      case record_event(provider, raw) do
        {:recorded, effect} ->
          {:cont, {done ++ [raw], applied + if(effect, do: 1, else: 0), nil}}

        {:stop, reason} ->
          {:halt, {done, applied, reason}}
      end
    end)
  end

  defp record_event(provider, raw) do
    case Events.ingest(provider, raw) do
      {:ok, status} ->
        {:recorded, status in [:processed, :ignored]}

      {:error, :invalid_payload} ->
        Issues.open(
          provider.name(),
          provider.mode(),
          "event_failed",
          "event",
          to_string(raw["event_id"] || "unreadable"),
          nil,
          %{
            error: "unreadable event in the provider's log"
          }
        )

        {:recorded, false}
    end
  rescue
    exception -> {:stop, Exception.message(exception)}
  end

  defp sweep_transactions(provider, pages, lookback_s) do
    cursor = cursor(provider, "transactions")
    since = cursor.watermark || DateTime.add(DateTime.utc_now(), -lookback_s)

    if waiting?(cursor),
      do: %{waiting_until: cursor.retry_after, complete: false},
      else:
        read_transactions(provider, cursor, since, pages, %{
          seen: 0,
          recovered: 0,
          latest: since,
          unsettled: nil
        })
  end

  defp read_transactions(_provider, cursor, _since, 0, acc),
    do: finish(cursor, Map.put(acc, :complete, false))

  defp read_transactions(provider, cursor, since, left, acc) do
    case provider.list_transactions(since, if(cursor.complete, do: nil, else: cursor.cursor)) do
      {:ok, %{items: items, has_more: more, next: next}} ->
        acc = Enum.reduce(items, acc, &recover_one(provider, &1, &2))

        cond do
          more and (is_nil(next) or next == cursor.cursor) ->
            stalled(provider, cursor, :cursor_not_advancing, acc)

          more ->
            cursor =
              save(cursor, %{
                cursor: next,
                complete: false,
                pages: cursor.pages + 1,
                last_error: nil,
                retry_after: nil
              })

            read_transactions(provider, cursor, since, left - 1, acc)

          true ->
            watermark = DateTime.add(earliest(acc.latest, acc.unsettled), -@overlap_s)

            cursor =
              save(cursor, %{
                cursor: nil,
                complete: true,
                watermark: watermark,
                pages: cursor.pages + 1,
                last_error: nil,
                retry_after: nil
              })

            recovered(provider, cursor.resource)
            finish(cursor, Map.put(acc, :complete, true))
        end

      {:error, reason} ->
        stalled(provider, cursor, reason, acc)
    end
  end

  defp recover_one(provider, raw, acc) do
    acc = %{acc | seen: acc.seen + 1}

    case Payload.transaction(raw) do
      {:ok, txn} ->
        latest =
          if txn.updated_at,
            do: Enum.max([acc.latest, txn.updated_at], DateTime),
            else: acc.latest

        acc = %{acc | latest: latest}

        case txn.status == "completed" and recover(provider, txn) do
          :recovered -> %{acc | recovered: acc.recovered + 1}
          :failed -> %{acc | unsettled: earliest(txn.updated_at || acc.latest, acc.unsettled)}
          _ -> acc
        end

      _ ->
        acc
    end
  end

  defp earliest(at, nil), do: at
  defp earliest(at, other), do: Enum.min([at, other], DateTime)

  defp recover(provider, txn) do
    known =
      Repo.one(
        from(t in BillingTransaction,
          where:
            t.provider == ^provider.name() and t.mode == ^provider.mode() and
              t.external_id == ^txn.external_id,
          select: t.credits_granted_micros
        )
      )

    if known in [nil, 0], do: settle(provider, txn), else: :known
  end

  defp settle(provider, txn) do
    case Repo.transaction(fn -> apply_or_rollback(provider, txn) end) do
      {:ok, row} ->
        if row.credits_granted_micros > 0, do: :recovered, else: :known

      {:error, reason} ->
        Issues.open(
          provider.name(),
          provider.mode(),
          "missing_local",
          "transaction",
          txn.external_id,
          nil,
          %{
            error: StabileoBilling.Redact.reason(reason)
          }
        )

        :failed
    end
  end

  defp apply_or_rollback(provider, txn) do
    case Fulfillment.apply_transaction(provider.name(), provider.mode(), txn) do
      {:ok, row} -> row
      {:error, reason} -> Repo.rollback(reason)
    end
  end

  defp subscriptions(provider) do
    local =
      Repo.all(
        from(s in BillingSubscription,
          where:
            s.provider == ^provider.name() and s.mode == ^provider.mode() and
              s.status in ^BillingSubscription.live_statuses()
        )
      )

    unread = Enum.flat_map(local, &check_subscription(provider, &1))
    record_subscriptions(provider, cursor(provider, "subscriptions"), unread)
    length(local)
  end

  defp record_subscriptions(provider, cursor, []) do
    save(cursor, %{complete: true, last_error: nil})
    recovered(provider, cursor.resource)
  end

  defp record_subscriptions(provider, cursor, unread) do
    error = "not read: " <> Enum.join(unread, ", ")
    warn_if_stuck(provider, cursor, error, true)
    save(cursor, %{complete: false, last_error: String.slice(error, 0, 500)})
  end

  defp check_subscription(provider, sub) do
    with {:ok, raw} <- provider.get_subscription(sub.external_id),
         {:ok, remote} <- Payload.subscription(raw),
         {:ok, {:ok, saved}} <-
           Repo.transaction(fn ->
             Fulfillment.apply_subscription(provider.name(), provider.mode(), remote)
           end) do
      drift(provider, sub, saved, remote)
      []
    else
      error ->
        Logger.warning(
          "billing reconciliation: subscription #{sub.external_id}: #{StabileoBilling.Redact.reason(error)}"
        )

        [sub.external_id]
    end
  end

  defp drift(_provider, _sub, :erased, _remote), do: :ok
  defp drift(_provider, _sub, %{status: status}, %{status: status}), do: :ok

  defp drift(provider, sub, saved, remote) do
    Issues.open(
      provider.name(),
      provider.mode(),
      "state_mismatch",
      "subscription",
      sub.external_id,
      sub.account_id,
      %{
        local: saved.status,
        provider: remote.status
      }
    )
  end

  defp cursor(provider, resource) do
    attrs = %{provider: provider.name(), mode: provider.mode(), resource: resource}

    Repo.get_by(BillingSyncCursor, attrs) ||
      %BillingSyncCursor{}
      |> BillingSyncCursor.changeset(attrs)
      |> Repo.insert!(on_conflict: :nothing)
      |> then(fn _ -> Repo.get_by!(BillingSyncCursor, attrs) end)
  end

  defp waiting?(%BillingSyncCursor{retry_after: nil}), do: false

  defp waiting?(%BillingSyncCursor{retry_after: at}),
    do: DateTime.compare(at, DateTime.utc_now()) == :gt

  defp save(cursor, attrs) do
    cursor
    |> BillingSyncCursor.changeset(Map.put(attrs, :last_run_at, DateTime.utc_now()))
    |> Repo.update!()
  end

  defp finish(cursor, report),
    do: Map.merge(report, %{cursor: cursor.cursor, pages: cursor.pages})

  defp stalled(provider, cursor, reason, report) do
    warn_if_stuck(provider, cursor, StabileoBilling.Redact.reason(reason), true)

    retry = with {:rate_limited, seconds} <- reason, do: DateTime.add(DateTime.utc_now(), seconds)
    retry = if match?(%DateTime{}, retry), do: retry, else: nil

    cursor =
      save(cursor, %{
        last_error: StabileoBilling.Redact.reason(reason, 500),
        retry_after: retry,
        complete: false
      })

    Logger.warning(
      "billing reconciliation (#{provider.name()} #{cursor.resource}) stopped: #{StabileoBilling.Redact.reason(reason)}"
    )

    finish(
      cursor,
      Map.merge(report, %{
        complete: false,
        error: StabileoBilling.Redact.reason(reason),
        retry_after: retry
      })
    )
  end
end
