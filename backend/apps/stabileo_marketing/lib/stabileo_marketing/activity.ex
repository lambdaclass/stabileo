defmodule StabileoMarketing.Activity do
  @moduledoc """
  Nothing is recorded for an account whose current `usage_analytics` consent is not granted. The
  consent and the account's state are read under the account's lock, in the transaction that
  writes: a withdrawal or a restriction either waits for it or is seen by it.

  The browser reports `first_analysis`, `first_save`, `first_export` and `first_tutorial`; the
  other milestones are the server's own and are never taken from a request. `activation` is the
  first analysis or finished walkthrough within 7 days of signing up, and `returned` the first
  new day of use between days 1 and 7 after it, as the acquisition report counts it.
  """

  alias StabileoAuth.Consents
  alias StabileoMarketing.{Conversions, Days}
  alias StabileoRepo.{AccountLock, Repo}
  alias StabileoRepo.Schemas.{Account, AccountActiveDay, AccountMilestone}

  @reported ~w(first_analysis first_save first_export first_tutorial)
  @activating [{"first_analysis", "solve"}, {"first_tutorial", "tutorial"}]
  @first_week_seconds 7 * 86_400

  def reported, do: @reported

  @doc "Answers the milestones newly recorded, so the browser sends each pixel event only once."
  def record(%Account{} = account, kinds, attribution, page, metadata) do
    Repo.transaction(fn ->
      with :ok <- AccountLock.share(account.id),
           true <- Consents.current(account).usage_analytics do
        record_granted(Repo.get!(Account, account.id), kinds, attribution, page, metadata)
      else
        _ -> []
      end
    end)
  end

  defp record_granted(account, kinds, attribution, page, metadata) do
    now = DateTime.utc_now() |> DateTime.truncate(:second)
    today = Days.local_date(now)

    {new_days, _} =
      Repo.insert_all(
        AccountActiveDay,
        [%{id: Ecto.UUID.generate(), account_id: account.id, day: today}],
        on_conflict: :nothing,
        conflict_target: [:account_id, :day]
      )

    reported =
      kinds
      |> List.wrap()
      |> Enum.filter(&(&1 in @reported))
      |> Enum.uniq()
      |> Enum.filter(&new_milestone?(account, &1, now))

    activated = activation(account, reported, now)
    returned = if new_days == 1, do: returned(account, today, now), else: []

    reported
    |> conversions(activated, returned)
    |> Enum.each(&enqueue(&1, account, attribution, page, metadata))

    reported ++ Enum.map(activated, &elem(&1, 0)) ++ returned
  end

  defp conversions(reported, activated, returned) do
    saves = for "first_save" <- reported, do: :first_save
    saves ++ Enum.map(activated, fn {_kind, via} -> {:activation, via} end) ++ Enum.map(returned, fn _ -> :return end)
  end

  defp enqueue(conversion, account, attribution, page, metadata) do
    result =
      case conversion do
        :first_save -> Conversions.enqueue_first_save(account, attribution, page, metadata)
        {:activation, via} -> Conversions.enqueue_activation(account, attribution, page, metadata, via)
        :return -> Conversions.enqueue_return(account, attribution, page, metadata)
      end

    with {:error, reason} <- result, do: Repo.rollback(reason)
  end

  defp activation(account, reported, now) do
    with {_kind, via} <- Enum.find(@activating, fn {kind, _via} -> kind in reported end),
         true <- DateTime.diff(now, account.inserted_at) < @first_week_seconds,
         true <- new_milestone?(account, "activation", now) do
      [{"activation", via}]
    else
      _ -> []
    end
  end

  defp returned(account, today, now) do
    if Date.diff(today, Days.local_date(account.inserted_at)) in 1..7 and new_milestone?(account, "returned", now),
      do: ["returned"],
      else: []
  end

  defp new_milestone?(account, kind, now) do
    row = %{id: Ecto.UUID.generate(), account_id: account.id, kind: kind, occurred_at: now, inserted_at: now}

    case Repo.insert_all(AccountMilestone, [row], on_conflict: :nothing, conflict_target: [:account_id, :kind]) do
      {1, _} -> true
      {0, _} -> false
    end
  end
end
