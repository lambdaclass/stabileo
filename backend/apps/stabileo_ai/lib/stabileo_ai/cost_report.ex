defmodule StabileoAi.CostReport do
  @moduledoc """
  What the AI service really costs Stabileo, by operation and model, from the requests' metadata
  only: no prompt, answer, model or drawing is read or kept for it. A cost OpenRouter reported
  (`reported`, `fetched`) is real; a request whose cost never came (`missing`) is shown apart, with
  an estimate from the same model's real cost per token in the period, never added to the real one.

  Requests made with a person's own key never reach Stabileo and are not here: they cost Stabileo
  nothing, and the app does not report them.
  """

  import Ecto.Query

  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.AiRequest

  def compute(from, to) do
    rows =
      Repo.all(
        from(r in AiRequest,
          where: r.inserted_at >= ^from and r.inserted_at < ^to,
          select: %{
            operation: coalesce(r.operation, "other"),
            model: r.model,
            provider: r.provider,
            status: r.status,
            cost_status: r.cost_status,
            attempt: r.attempt,
            session: r.work_session_id,
            input: r.input_tokens + r.cached_input_tokens + r.cache_write_tokens,
            output: r.output_tokens,
            cost: r.provider_cost_micros,
            charged: r.charged_micros,
            duration: r.duration_ms
          }
        )
      )

    rates = rates(rows)

    %{
      from: from,
      to: to,
      funding: "stabileo",
      totals: summarize(rows, rates),
      by_operation:
        rows
        |> Enum.group_by(& &1.operation)
        |> Map.new(fn {k, v} -> {k, summarize(v, rates)} end),
      by_model:
        rows
        |> Enum.group_by(&{&1.provider, &1.model})
        |> Enum.map(fn {{p, m}, v} ->
          Map.merge(%{provider: p, model: m}, summarize(v, rates))
        end),
      sessions: sessions(rows)
    }
  end

  defp rates(rows) do
    rows
    |> Enum.filter(&(&1.cost_status in ["reported", "fetched"] and &1.input + &1.output > 0))
    |> Enum.group_by(& &1.model)
    |> Map.new(fn {model, list} ->
      tokens = Enum.sum(Enum.map(list, &(&1.input + &1.output)))
      {model, Enum.sum(Enum.map(list, & &1.cost)) / tokens}
    end)
  end

  defp summarize(rows, rates) do
    real = Enum.filter(rows, &(&1.cost_status in ["reported", "fetched"]))
    missing = Enum.filter(rows, &(&1.cost_status == "missing"))
    costs = real |> Enum.map(& &1.cost) |> Enum.sort()
    durations = rows |> Enum.map(& &1.duration) |> Enum.reject(&is_nil/1) |> Enum.sort()

    %{
      requests: length(rows),
      retries: Enum.count(rows, &(&1.attempt > 0)),
      failed: Enum.count(rows, &(&1.status == "failed")),
      cancelled: Enum.count(rows, &(&1.status == "cancelled")),
      input_tokens: Enum.sum(Enum.map(rows, & &1.input)),
      output_tokens: Enum.sum(Enum.map(rows, & &1.output)),
      cost_reported_micros: Enum.sum(costs),
      charged_micros: Enum.sum(Enum.map(rows, & &1.charged)),
      cost_missing_requests: length(missing),
      cost_estimated_micros:
        missing
        |> Enum.map(&round((&1.input + &1.output) * Map.get(rates, &1.model, 0.0)))
        |> Enum.sum(),
      cost_p50_micros: pct(costs, 0.5),
      cost_p90_micros: pct(costs, 0.9),
      cost_p95_micros: pct(costs, 0.95),
      cost_p99_micros: pct(costs, 0.99),
      duration_p50_ms: pct(durations, 0.5),
      duration_p95_ms: pct(durations, 0.95)
    }
  end

  defp sessions(rows) do
    per =
      rows
      |> Enum.filter(&(&1.session && &1.cost_status in ["reported", "fetched"]))
      |> Enum.group_by(& &1.session)
      |> Enum.map(fn {_s, list} -> {length(list), Enum.sum(Enum.map(list, & &1.cost))} end)

    costs = per |> Enum.map(&elem(&1, 1)) |> Enum.sort()
    calls = per |> Enum.map(&elem(&1, 0)) |> Enum.sort()

    %{
      sessions: length(per),
      calls_p50: pct(calls, 0.5),
      calls_p90: pct(calls, 0.9),
      cost_p50_micros: pct(costs, 0.5),
      cost_p90_micros: pct(costs, 0.9),
      cost_p95_micros: pct(costs, 0.95),
      cost_p99_micros: pct(costs, 0.99)
    }
  end

  defp pct([], _p), do: nil
  defp pct(sorted, p), do: Enum.at(sorted, max(0, ceil(p * length(sorted)) - 1))
end
