defmodule StabileoAi.Monitor.Readings do
  @moduledoc "The history of an environment's key and account at OpenRouter."

  import Ecto.Query

  alias StabileoAi.ProviderKey
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.AiProviderReading

  @series_days 14
  @kept_days 120

  @doc "Keeps a reading. A second one within the same second, after the limit was changed, takes its place."
  def store(environment, %ProviderKey{} = key, account, fingerprint, now) do
    %AiProviderReading{}
    |> AiProviderReading.changeset(
      Map.merge(
        %{
          environment: environment,
          taken_at: now,
          fingerprint: fingerprint,
          limit_micros: key.limit,
          remaining_micros: key.remaining,
          reset: key.reset,
          expires_at: key.expires_at,
          spent_day_micros: key.spent_day,
          spent_week_micros: key.spent_week,
          spent_month_micros: key.spent_month,
          spent_total_micros: key.spent_total,
          byok_in_limit: key.byok_in_limit?,
          byok_month_micros: key.byok_month,
          byok_total_micros: key.byok_total,
          balance_micros: account && account.balance,
          account_spent_micros: account && account.spent
        },
        effective(key.effective)
      )
    )
    |> Repo.insert(
      on_conflict: {:replace_all_except, [:id, :environment, :taken_at, :inserted_at]},
      conflict_target: [:environment, :taken_at]
    )
  end

  defp effective(nil), do: %{}

  defp effective(cap) do
    %{
      effective_scope: cap.scope,
      effective_limit_micros: cap.limit,
      effective_remaining_micros: cap.remaining,
      effective_reset: cap.reset,
      effective_resets_at: cap.resets_at
    }
  end

  def last(environment) do
    Repo.one(
      from(r in AiProviderReading,
        where: r.environment == ^environment,
        order_by: [desc: r.taken_at],
        limit: 1
      )
    )
  end

  @doc "The cap that stops requests first, or nil for a key without one."
  def cap(%AiProviderReading{effective_limit_micros: limit} = reading) when is_integer(limit) do
    %{
      scope: reading.effective_scope,
      limit: limit,
      remaining: reading.effective_remaining_micros,
      reset: reading.effective_reset,
      resets_at: reading.effective_resets_at
    }
  end

  def cap(_reading), do: nil

  def recent(environment, now) do
    since = DateTime.add(now, -@series_days, :day)

    Repo.all(
      from(r in AiProviderReading,
        where: r.environment == ^environment and r.taken_at >= ^since and r.taken_at <= ^now,
        order_by: r.taken_at,
        select:
          map(r, [
            :taken_at,
            :fingerprint,
            :spent_total_micros,
            :byok_in_limit,
            :byok_total_micros,
            :balance_micros,
            :account_spent_micros
          ])
      )
    )
  end

  @doc "What counts against the key's limit, as a running total."
  def key_series(readings) do
    for r <- readings do
      byok = if r.byok_in_limit, do: r.byok_total_micros, else: 0

      %{
        at: r.taken_at,
        spent: r.spent_total_micros + byok,
        fingerprint: {r.fingerprint, r.byok_in_limit}
      }
    end
  end

  @doc "What every key of the account has spent, as a running total."
  def account_series(readings) do
    for %{account_spent_micros: spent} = r when is_integer(spent) <- readings,
        do: %{at: r.taken_at, spent: spent, fingerprint: :account}
  end

  @doc "Since when the balance has been under `threshold` without a break, or nil."
  def low_since(readings, threshold) when is_integer(threshold) do
    readings
    |> Enum.filter(&is_integer(&1.balance_micros))
    |> Enum.reverse()
    |> Enum.take_while(&(&1.balance_micros < threshold))
    |> List.last()
    |> then(&(&1 && &1.taken_at))
  end

  def low_since(_readings, _threshold), do: nil

  @doc "What was spent on each of the last `days` UTC days, by the last reading of each."
  def by_day(environment, now, days) do
    since = now |> DateTime.to_date() |> Date.add(1 - days) |> DateTime.new!(~T[00:00:00])

    Repo.all(
      from(r in AiProviderReading,
        where: r.environment == ^environment and r.taken_at >= ^since and r.taken_at <= ^now,
        group_by: [fragment("?::date", r.taken_at), r.fingerprint],
        select: {fragment("?::date", r.taken_at), max(r.spent_day_micros)}
      )
    )
    |> Enum.reduce(%{}, fn {date, spent}, days -> Map.update(days, date, spent, &(&1 + spent)) end)
    |> Enum.sort_by(&elem(&1, 0), Date)
    |> Enum.map(fn {date, spent} -> %{date: date, micros: spent} end)
  end

  def prune(environment, now) do
    before = DateTime.add(now, -@kept_days, :day)

    Repo.delete_all(
      from(r in AiProviderReading, where: r.environment == ^environment and r.taken_at < ^before)
    )
  end
end
