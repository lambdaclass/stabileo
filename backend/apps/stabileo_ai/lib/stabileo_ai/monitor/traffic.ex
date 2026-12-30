defmodule StabileoAi.Monitor.Traffic do
  @moduledoc """
  What this server's own requests say: that OpenRouter answers, how it refuses, and what they
  cost by its account. Counts and amounts only, never who asked nor what for.
  """

  import Ecto.Query

  alias StabileoAi.ProviderFailure
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.AiRequest

  @ours for category <- ProviderFailure.categories(),
            ProviderFailure.ours?(%ProviderFailure{category: category}),
            do: category
  @transient ~w(in_flight_budget rate_limited no_provider provider_error timeout connection)
  @refusal_s 6 * 3600
  @transient_s 15 * 60
  @day_s 86_400
  @costliest_days 14

  def read(now) do
    last_success = last_success()

    since =
      later(last_success && last_success.started_at, DateTime.add(now, -@refusal_s, :second))

    refusals = counts(@ours, since)
    troubles = counts(@transient, DateTime.add(now, -@transient_s, :second))

    %{
      last_success_at: last_success && last_success.finished_at,
      active: active(now),
      costliest: costliest(now),
      refused: total(refusals),
      refusal: most(refusals),
      troubled: total(troubles),
      trouble: most(troubles),
      finished: finished_since(DateTime.add(now, -@transient_s, :second)),
      finished_day: finished_since(DateTime.add(now, -@day_s, :second)),
      failures_day:
        Map.new(counts(ProviderFailure.categories(), DateTime.add(now, -@day_s, :second)))
    }
  end

  # By when it started: one accepted before the refusals and answered after them proves nothing.
  defp last_success do
    Repo.one(
      from(r in AiRequest,
        where: r.status == "completed" and not is_nil(r.finished_at),
        order_by: [desc: r.inserted_at],
        limit: 1,
        select: %{started_at: r.inserted_at, finished_at: r.finished_at}
      )
    )
  end

  defp later(nil, at), do: at
  defp later(a, b), do: if(DateTime.compare(a, b) == :gt, do: a, else: b)

  defp counts(categories, since) do
    Repo.all(
      from(r in AiRequest,
        where: r.finished_at > ^since and r.failure in ^categories,
        group_by: r.failure,
        select: {r.failure, count()}
      )
    )
  end

  defp total(counts), do: counts |> Enum.map(&elem(&1, 1)) |> Enum.sum()
  defp most([]), do: nil
  defp most(counts), do: counts |> Enum.max_by(&elem(&1, 1)) |> elem(0)

  defp finished_since(since) do
    Repo.aggregate(
      from(r in AiRequest, where: r.finished_at > ^since and r.status != "cancelled"),
      :count
    )
  end

  defp active(now) do
    since = DateTime.add(now, -StabileoAi.Requests.stale_after_s(), :second)

    Repo.aggregate(
      from(r in AiRequest, where: r.status == "started" and r.inserted_at > ^since),
      :count
    )
  end

  defp costliest(now) do
    since = DateTime.add(now, -@costliest_days, :day)

    Repo.aggregate(
      from(r in AiRequest, where: r.finished_at > ^since),
      :max,
      :provider_cost_micros
    ) || 0
  end

  @doc """
  What Stabileo recorded as OpenRouter's cost since `since`, with the requests whose cost is still
  to come and those it never learned.
  """
  def recorded(since) do
    Repo.one(
      from(r in AiRequest,
        where: r.finished_at >= ^since,
        select: %{
          micros: type(coalesce(sum(r.provider_cost_micros), 0), :integer),
          pending: filter(count(), r.cost_status == "pending"),
          missing: filter(count(), r.cost_status == "missing")
        }
      )
    )
  end
end
