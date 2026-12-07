defmodule StabileoAuth.Autoresearch.Analytics do
  @moduledoc """
  Daily spend/proof time series and per-preset cost-effectiveness rollups
  for the Admin Autoresearch console.
  """

  import Ecto.Query

  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.AutoresearchRun

  @default_days 14

  @doc "Return the last `days` UTC calendar days of Autoresearch spend, GPU minutes, attempts, and proofs."
  def daily_series(days \\ @default_days) when is_integer(days) and days in 1..90 do
    today = Date.utc_today()
    first = Date.add(today, -(days - 1))
    since = DateTime.new!(first, ~T[00:00:00], "Etc/UTC")

    rows =
      from(r in AutoresearchRun,
        where: coalesce(r.started_at, r.inserted_at) >= ^since,
        select: %{
          day:
            selected_as(
              fragment("CAST(COALESCE(?, ?) AS date)", r.started_at, r.inserted_at),
              :day
            ),
          usd: coalesce(sum(r.usd_spent), ^Decimal.new(0)),
          gpu_minutes: coalesce(sum(r.gpu_minutes), 0.0),
          attempts: coalesce(sum(r.attempts), 0),
          proved: count(fragment("CASE WHEN ? THEN 1 END", r.proved)),
          runs: count(r.id)
        },
        group_by: selected_as(:day)
      )
      |> Repo.all()
      |> Map.new(&{&1.day, &1})

    Enum.map(Date.range(first, today), fn day ->
      row = Map.get(rows, day)

      %{
        date: Date.to_iso8601(day),
        usd: if(row, do: Float.round(Decimal.to_float(row.usd), 4), else: 0.0),
        gpu_minutes: if(row, do: Float.round(row.gpu_minutes * 1.0, 2), else: 0.0),
        attempts: if(row, do: row.attempts, else: 0),
        proved: if(row, do: row.proved, else: 0),
        runs: if(row, do: row.runs, else: 0)
      }
    end)
  end

  @doc "Per-preset run, attempt, proof, spend, and USD-per-proof breakdown over the recent window."
  def model_breakdown(days \\ 90) when is_integer(days) and days in 1..365 do
    since = DateTime.new!(Date.add(Date.utc_today(), -(days - 1)), ~T[00:00:00], "Etc/UTC")

    from(r in AutoresearchRun,
      where: r.dry_run == false and coalesce(r.started_at, r.inserted_at) >= ^since,
      group_by: [r.preset, r.provider],
      select: %{
        preset: r.preset,
        provider: r.provider,
        runs: count(r.id),
        proved: count(fragment("CASE WHEN ? THEN 1 END", r.proved)),
        attempts: coalesce(sum(r.attempts), 0),
        usd_spent: coalesce(sum(r.usd_spent), ^Decimal.new(0)),
        gpu_minutes: coalesce(sum(r.gpu_minutes), 0.0)
      },
      order_by: [desc: count(fragment("CASE WHEN ? THEN 1 END", r.proved)), desc: count(r.id)]
    )
    |> Repo.all()
    |> Enum.map(fn row ->
      usd = Float.round(Decimal.to_float(row.usd_spent), 4)

      %{
        preset: row.preset,
        provider: row.provider,
        runs: row.runs,
        proved: row.proved,
        attempts: row.attempts,
        usd_spent: usd,
        gpu_minutes: Float.round(row.gpu_minutes * 1.0, 2),
        usd_per_proof: if(row.proved > 0, do: Float.round(usd / row.proved, 4), else: nil)
      }
    end)
  end
end
