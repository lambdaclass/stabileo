defmodule StabileoAi.ProviderKey do
  @moduledoc """
  What OpenRouter says of the key this server uses: its limit, what is left of it and what it has
  spent, in millionths of a dollar. Read with the key itself, so it needs no other permission.

  `effective` is the cap that cuts requests first, which can be one the organization set below the
  key's own limit. Nothing here says how much credit the account has.
  """

  alias StabileoAi.{ProviderFailure, ProviderHttp}

  @resets ~w(daily weekly monthly)
  @scopes ~w(workspace_default_member workspace_default_key member api_key workspace key_limit)
  @spend [
    spent_day: "usage_daily",
    spent_week: "usage_weekly",
    spent_month: "usage_monthly",
    spent_total: "usage"
  ]
  @byok [
    byok_day: "byok_usage_daily",
    byok_week: "byok_usage_weekly",
    byok_month: "byok_usage_monthly",
    byok_total: "byok_usage"
  ]

  defstruct [
    :limit,
    :remaining,
    :reset,
    :effective,
    :expires_at,
    :label,
    :spent_day,
    :spent_week,
    :spent_month,
    :spent_total,
    byok_in_limit?: false,
    byok_day: 0,
    byok_week: 0,
    byok_month: 0,
    byok_total: 0
  ]

  @type cap :: %{
          scope: String.t(),
          limit: integer(),
          remaining: integer(),
          reset: String.t() | nil,
          resets_at: DateTime.t() | nil
        }
  @type t :: %__MODULE__{}

  @spec fetch() ::
          {:ok, t()} | {:error, :not_configured | :invalid_answer | ProviderFailure.t()}
  def fetch do
    case StabileoAi.api_key() do
      nil -> {:error, :not_configured}
      key -> fetch(StabileoAi.base_url() <> "/key", key)
    end
  end

  @doc "Reads a key from `url`, an address of this server's own configuration, with `credential`."
  def fetch(url, credential) do
    :get
    |> ProviderHttp.request(url, [{"authorization", "Bearer " <> credential}])
    |> answered()
  end

  @doc "Whether the key may still spend, as far as its caps say."
  def room?(%__MODULE__{} = key),
    do: above_zero?(key.remaining) and above_zero?(key.effective && key.effective.remaining)

  defp above_zero?(nil), do: true
  defp above_zero?(micros), do: micros > 0

  defp answered({:ok, 200, _headers, %{"data" => %{} = data}}), do: parse(data)
  defp answered({:ok, 200, _headers, _body}), do: {:error, :invalid_answer}

  defp answered({:ok, status, headers, body}),
    do: {:error, ProviderFailure.classify(status, headers, Jason.encode!(body))}

  defp answered({:error, :invalid_answer}), do: {:error, :invalid_answer}
  defp answered({:error, reason}), do: {:error, ProviderFailure.unreachable(reason)}

  @doc "Reads the `data` of a key as OpenRouter answers it, refusing one with figures missing."
  def parse(%{} = data) do
    with {:ok, limit} <- limit(data, "limit"),
         {:ok, remaining} <- limit(data, "limit_remaining"),
         true <- is_nil(limit) == is_nil(remaining),
         {:ok, spend} <- amounts(data, @spend) do
      byok =
        case amounts(data, @byok) do
          {:ok, byok} -> byok
          :error -> %{}
        end

      own = %{
        limit: limit,
        remaining: remaining,
        reset: reset(data["limit_reset"]),
        expires_at: at(data["expires_at"]),
        label: if(is_binary(data["label"]), do: data["label"]),
        byok_in_limit?: data["include_byok_in_limit"] == true
      }

      key = struct!(__MODULE__, own |> Map.merge(spend) |> Map.merge(byok))
      {:ok, %{key | effective: effective(data["effective_budget"], key)}}
    else
      _ -> {:error, :invalid_answer}
    end
  end

  defp limit(data, field) do
    case Map.fetch(data, field) do
      {:ok, nil} -> {:ok, nil}
      {:ok, value} when is_number(value) -> {:ok, micros(value)}
      _ -> :error
    end
  end

  defp amounts(data, fields) do
    Enum.reduce_while(fields, {:ok, %{}}, fn {name, field}, {:ok, read} ->
      case data[field] do
        value when is_number(value) -> {:cont, {:ok, Map.put(read, name, micros(value))}}
        _ -> {:halt, :error}
      end
    end)
  end

  defp effective(%{"limit_usd" => limit, "remaining_usd" => remaining} = budget, _key)
       when is_number(limit) and is_number(remaining) do
    %{
      scope: if(budget["scope"] in @scopes, do: budget["scope"], else: "other"),
      limit: micros(limit),
      remaining: micros(remaining),
      reset: reset(budget["reset_interval"]),
      resets_at: at(budget["resets_at"])
    }
  end

  defp effective(_budget, %{limit: nil}), do: nil

  defp effective(_budget, key) do
    %{
      scope: "key_limit",
      limit: key.limit,
      remaining: key.remaining,
      reset: key.reset,
      resets_at: nil
    }
  end

  defp reset(value) when value in @resets, do: value
  defp reset(_value), do: nil

  defp at(value) when is_binary(value) do
    case DateTime.from_iso8601(value) do
      {:ok, at, _offset} -> DateTime.truncate(at, :second)
      _ -> nil
    end
  end

  defp at(_value), do: nil

  @doc "What counts against the limit in its current period."
  def used(%__MODULE__{limit: limit, remaining: remaining}) when is_integer(limit),
    do: limit - remaining

  def used(%__MODULE__{} = key) do
    {spent, byok} =
      case key.reset do
        "daily" -> {key.spent_day, key.byok_day}
        "weekly" -> {key.spent_week, key.byok_week}
        "monthly" -> {key.spent_month, key.byok_month}
        nil -> {key.spent_total, key.byok_total}
      end

    if key.byok_in_limit?, do: spent + byok, else: spent
  end

  @doc "Dollars as OpenRouter writes them, in millionths."
  def micros(value) when is_number(value), do: round(value * 1_000_000)
end
