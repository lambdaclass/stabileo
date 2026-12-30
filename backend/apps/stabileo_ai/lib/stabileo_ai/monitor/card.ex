defmodule StabileoAi.Monitor.Card do
  @moduledoc """
  One environment as the admin site shows it. `build/1` makes this server's own; `parse/2` reads
  the one another environment answers, field by field, and refuses any that is not as expected.
  Neither holds a key, its name, a person or what OpenRouter wrote.
  """

  alias StabileoAi.Monitor.{Alerts, Readings, Rules, Situation, Traffic}
  alias StabileoAi.ProviderFailure
  alias StabileoRepo.Schemas.{AiProviderAlert, AiProviderMonitor}

  @days 30
  @largest 1_000_000_000_000_000
  @resets ~w(daily weekly monthly)

  def build(%Situation{} = s) do
    midnight = DateTime.new!(DateTime.to_date(s.now), ~T[00:00:00])
    month = DateTime.new!(s.now |> DateTime.to_date() |> Date.beginning_of_month(), ~T[00:00:00])

    %{
      environment: s.environment,
      state: state(s),
      failure: s.key_failure,
      taken_at: s.reading && s.reading.taken_at,
      attempted_at: s.monitor.last_attempt_at,
      rotated_at: s.monitor.rotated_at,
      expires_at: s.expires_at,
      spent: spent(s.reading),
      byok: byok(s.reading),
      limit: limit(s.cap),
      key_limit: key_limit(s.reading),
      outlook: %{
        reserve_micros: s.outlook.reserve,
        reserve_basis: to_string(s.outlook.reserve_basis),
        rate_micros: s.outlook.rate,
        hours_left: s.outlook.hours_left && Float.round(s.outlook.hours_left, 1),
        runs_out_at: s.outlook.runs_out_at,
        before_reset: s.outlook.before_reset
      },
      inference: %{
        last_success_at: s.traffic.last_success_at,
        active: s.traffic.active,
        finished_day: s.traffic.finished_day,
        failures_day: s.traffic.failures_day
      },
      recorded: %{day: Traffic.recorded(midnight), month: Traffic.recorded(month)},
      days: Readings.by_day(s.environment, s.now, @days),
      alerts:
        for(
          a <- Alerts.open(s.environment),
          do: Map.take(a, [:kind, :level, :severity, :opened_at])
        )
    }
  end

  defp state(%{reading: nil, key_failure: nil}), do: "waiting"
  defp state(%{key_known?: true, key_failure: nil}), do: "ok"
  defp state(%{key_known?: true}), do: "retrying"
  defp state(_situation), do: "stale"

  defp spent(nil), do: nil

  defp spent(r),
    do: %{
      day: r.spent_day_micros,
      week: r.spent_week_micros,
      month: r.spent_month_micros,
      total: r.spent_total_micros
    }

  defp byok(nil), do: nil
  defp byok(r), do: %{in_limit: r.byok_in_limit, month: r.byok_month_micros}

  defp limit(nil), do: nil

  defp limit(cap) do
    %{
      scope: cap.scope,
      limit_micros: cap.limit,
      remaining_micros: cap.remaining,
      used_percent: cap |> Rules.used_percent() |> Kernel.*(1.0) |> Float.round(1),
      reset: cap.reset,
      resets_at: cap.resets_at
    }
  end

  defp key_limit(%{limit_micros: limit} = r) when is_integer(limit),
    do: %{limit_micros: limit, remaining_micros: r.remaining_micros, reset: r.reset}

  defp key_limit(_reading), do: nil

  @scopes ~w(workspace_default_member workspace_default_key member api_key workspace key_limit other)

  defp shape do
    recorded = {:map, %{micros: :micros, pending: :count, missing: :count}}

    {:map,
     %{
       environment: {:in, AiProviderMonitor.environments()},
       state: {:in, ~w(waiting ok retrying stale)},
       failure: {:maybe, {:in, ["invalid_answer" | ProviderFailure.categories()]}},
       taken_at: {:maybe, :at},
       attempted_at: {:maybe, :at},
       rotated_at: {:maybe, :at},
       expires_at: {:maybe, :at},
       spent: {:maybe, {:map, %{day: :micros, week: :micros, month: :micros, total: :micros}}},
       byok: {:maybe, {:map, %{in_limit: :flag, month: :micros}}},
       limit:
         {:maybe,
          {:map,
           %{
             scope: {:in, @scopes},
             limit_micros: :micros,
             remaining_micros: :micros,
             used_percent: :number,
             reset: {:maybe, {:in, @resets}},
             resets_at: {:maybe, :at}
           }}},
       key_limit:
         {:maybe,
          {:map,
           %{
             limit_micros: :micros,
             remaining_micros: :micros,
             reset: {:maybe, {:in, @resets}}
           }}},
       outlook:
         {:map,
          %{
            reserve_micros: :micros,
            reserve_basis: {:in, ~w(measured minimum)},
            rate_micros: {:maybe, :micros},
            hours_left: {:maybe, :number},
            runs_out_at: {:maybe, :at},
            before_reset: {:maybe, :flag}
          }},
       inference:
         {:map,
          %{
            last_success_at: {:maybe, :at},
            active: :count,
            finished_day: :count,
            failures_day: {:counts, ProviderFailure.categories()}
          }},
       recorded: {:map, %{day: recorded, month: recorded}},
       days: {:list, {:map, %{date: :date, micros: :micros}}, @days + 1},
       alerts:
         {:list,
          {:map,
           %{
             kind: {:in, AiProviderAlert.kinds()},
             level: :count,
             severity: {:in, AiProviderAlert.severities()},
             opened_at: :at
           }}, 50}
     }}
  end

  @doc "The card another environment answered, if it is one and is of `environment`."
  def parse(answer, environment) do
    case cast(answer, shape()) do
      {:ok, %{environment: ^environment} = card} -> {:ok, card}
      _ -> :error
    end
  end

  defp cast(nil, {:maybe, _shape}), do: {:ok, nil}
  defp cast(value, {:maybe, shape}), do: cast(value, shape)

  defp cast(value, {:map, fields}) when is_map(value) do
    Enum.reduce_while(fields, {:ok, %{}}, fn {name, shape}, {:ok, read} ->
      with {:ok, raw} <- Map.fetch(value, to_string(name)), {:ok, field} <- cast(raw, shape) do
        {:cont, {:ok, Map.put(read, name, field)}}
      else
        _ -> {:halt, :error}
      end
    end)
  end

  defp cast(value, {:list, shape, longest}) when is_list(value) and length(value) <= longest do
    read = Enum.map(value, &cast(&1, shape))
    if :error in read, do: :error, else: {:ok, Enum.map(read, &elem(&1, 1))}
  end

  defp cast(value, {:counts, names}) when is_map(value) do
    if Enum.all?(value, fn {name, n} -> name in names and cast(n, :count) != :error end),
      do: {:ok, value},
      else: :error
  end

  defp cast(value, {:in, choices}), do: if(value in choices, do: {:ok, value}, else: :error)
  defp cast(value, :flag) when is_boolean(value), do: {:ok, value}
  defp cast(value, :count) when is_integer(value) and value in 0..@largest, do: {:ok, value}
  defp cast(value, :micros) when is_integer(value) and abs(value) <= @largest, do: {:ok, value}
  defp cast(value, :number) when is_number(value) and abs(value) <= @largest, do: {:ok, value}

  defp cast(value, :at) when is_binary(value) do
    case DateTime.from_iso8601(value) do
      {:ok, at, _offset} -> {:ok, DateTime.truncate(at, :second)}
      _ -> :error
    end
  end

  defp cast(value, :date) when is_binary(value) do
    case Date.from_iso8601(value) do
      {:ok, date} -> {:ok, date}
      _ -> :error
    end
  end

  defp cast(_value, _shape), do: :error
end
