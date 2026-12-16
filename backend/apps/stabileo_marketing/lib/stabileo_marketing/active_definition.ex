defmodule StabileoMarketing.ActiveDefinition do
  @moduledoc """
  What an active account is, in one of two ways:

    * days in a period: it used the app on at least `min_days` of the last `window` days
      (`weeks` and `min_weeks` are nil);
    * a weekly habit: it used the app on at least `min_days` days a week, in at least `min_weeks`
      of the last `weeks` weeks. Weeks are blocks of 7 days counted back from the day looked at,
      not calendar weeks, so the figure does not fall every Monday. `window` is `weeks * 7`.

  Either may also ask for a milestone (`require`) reached by that day. `current/0` is the one
  every admin sees, kept in `system_settings`; a request may bring its own to try it out.
  """

  alias StabileoRepo.Schemas.AccountMilestone
  alias StabileoRepo.SystemSettings

  @setting "active_definition"
  @fields ~w(min_days window weeks min_weeks require)
  @max_min_days 31
  @max_window 90
  @weeks 2..12
  @default %{min_days: 2, window: 30, weeks: nil, min_weeks: nil, require: nil}

  def default, do: @default

  @doc "The panel's definition; the default when none was saved or what was saved cannot be read."
  def current do
    with %{} = stored <- SystemSettings.get(@setting),
         {:ok, definition} <- parse(stored) do
      definition
    else
      _ -> @default
    end
  end

  def put(params) do
    with {:ok, definition} <- if(unset?(params), do: invalid(), else: parse(params)),
         {:ok, _} <-
           SystemSettings.set(
             @setting,
             definition,
             "Who counts as an active account in the admin site"
           ) do
      {:ok, definition}
    end
  end

  @doc "The definition a request brings, or the panel's when it brings none of its fields."
  def from_request(params) do
    if unset?(params), do: {:ok, current()}, else: parse(params)
  end

  defp unset?(params), do: Enum.all?(@fields, &(params[&1] in [nil, ""]))

  @doc "Reads the definition's fields; what is absent takes the default."
  def parse(params) do
    with {:ok, require} <- milestone(params["require"]),
         {:ok, weeks} <- whole(params["weeks"], nil, @weeks),
         {:ok, rhythm} <- rhythm(weeks, params) do
      {:ok, Map.put(rhythm, :require, require)}
    else
      _ -> invalid()
    end
  end

  defp rhythm(nil, params) do
    with true <- params["min_weeks"] in [nil, ""],
         {:ok, min_days} <- whole(params["min_days"], @default.min_days, 1..@max_min_days),
         {:ok, window} <- whole(params["window"], @default.window, 1..@max_window),
         true <- min_days <= window do
      {:ok, %{min_days: min_days, window: window, weeks: nil, min_weeks: nil}}
    end
  end

  defp rhythm(weeks, params) do
    with {:ok, min_days} <- whole(params["min_days"], 1, 1..7),
         {:ok, min_weeks} <- whole(params["min_weeks"], weeks, 1..weeks) do
      {:ok, %{min_days: min_days, window: weeks * 7, weeks: weeks, min_weeks: min_weeks}}
    end
  end

  defp whole(value, default, _range) when value in [nil, ""], do: {:ok, default}

  defp whole(value, _default, range) when is_binary(value) or is_integer(value) do
    case Integer.parse(to_string(value)) do
      {n, ""} -> if n in range, do: {:ok, n}, else: :error
      _ -> :error
    end
  end

  defp whole(_value, _default, _range), do: :error

  defp milestone(value) when value in [nil, "", "none"], do: {:ok, nil}
  defp milestone(value), do: if(value in AccountMilestone.kinds(), do: {:ok, value}, else: :error)

  defp invalid do
    {:error,
     {:validation,
      %{
        definition: [
          "min_days 1 to 31 and window 1 to 90, no shorter; or min_days 1 to 7, weeks 2 to 12 and min_weeks no more than weeks; require a milestone or nothing"
        ]
      }}}
  end
end
