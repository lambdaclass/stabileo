defmodule StabileoAi.ProviderFailure do
  @moduledoc """
  What a refusal by OpenRouter means for Stabileo, read from its status and `error.metadata`,
  never from its words. A 403 on its own does not say the money ran out.

  `retry_after` is set only when OpenRouter refused before generating and said how long the limit
  lasts, so asking again once cannot be charged twice. `asked_wait` is what it said, in seconds,
  whatever the refusal.
  """

  @categories ~w(key_limit org_budget account_credits in_flight_budget funds_unknown credential
                 moderation forbidden rate_limited no_provider provider_error timeout connection
                 invalid_request)
  @funds ~w(key_limit org_budget account_credits in_flight_budget funds_unknown)
  @refused_first @funds ++ ~w(credential moderation forbidden rate_limited no_provider)
  @temporary ~w(in_flight_budget rate_limited no_provider)
  @longest_wait_s 30

  defstruct [:category, :retry_after, :asked_wait]

  @type t :: %__MODULE__{
          category: String.t(),
          retry_after: pos_integer() | nil,
          asked_wait: non_neg_integer() | nil
        }

  def categories, do: @categories

  @doc "Money or quota of Stabileo's own: never the caller's balance."
  def funds?(%__MODULE__{category: category}), do: category in @funds

  @doc "Stabileo's to fix, so the caller hears of an interruption and staff of the cause."
  def ours?(%__MODULE__{category: category} = failure),
    do: funds?(failure) or category == "credential"

  @doc "Whether OpenRouter answered before any provider started to generate."
  def before_generation?(%__MODULE__{category: category}), do: category in @refused_first

  @doc "The refusal of an answer whose status is not 200."
  def classify(status, headers, body) do
    error = error_of(body)
    category = category(status, metadata(error))

    %__MODULE__{
      category: category,
      retry_after: wait(category, headers),
      asked_wait: seconds(headers)
    }
  end

  @doc "The error OpenRouter sends inside an answer that had already started with a 200, or nil."
  def within_answer(nil), do: nil

  def within_answer(error) do
    error = if is_map(error), do: error, else: %{}
    status = if is_integer(error["code"]), do: error["code"], else: 500
    %__MODULE__{category: category(status, metadata(error))}
  end

  def unreachable(:timeout), do: %__MODULE__{category: "timeout"}
  def unreachable(_reason), do: %__MODULE__{category: "connection"}

  defp category(status, %{"limit_source" => source}) when status in [402, 403],
    do: funds_category(source)

  defp category(402, %{"reason" => "in_flight_budget_exhausted"}), do: "in_flight_budget"
  defp category(402, _metadata), do: "funds_unknown"
  defp category(401, _metadata), do: "credential"

  defp category(403, metadata) do
    if Enum.any?(~w(reasons flagged_input patterns), &is_map_key(metadata, &1)),
      do: "moderation",
      else: "forbidden"
  end

  defp category(429, _metadata), do: "rate_limited"
  defp category(status, _metadata) when status in [408, 504, 524], do: "timeout"
  defp category(503, _metadata), do: "no_provider"
  defp category(status, _metadata) when status >= 500, do: "provider_error"
  defp category(_status, _metadata), do: "invalid_request"

  defp funds_category("openrouter_key_limit"), do: "key_limit"
  defp funds_category("openrouter_credits"), do: "account_credits"
  defp funds_category("openrouter_in_flight_budget"), do: "in_flight_budget"
  defp funds_category("openrouter_guardrail_budget"), do: "org_budget"
  defp funds_category("openrouter_workspace_budget"), do: "org_budget"
  defp funds_category(_source), do: "funds_unknown"

  defp wait(category, headers) when category in @temporary do
    case seconds(headers) do
      s when is_integer(s) and s <= @longest_wait_s -> if resendable?(headers), do: max(s, 1)
      _ -> nil
    end
  end

  defp wait(_category, _headers), do: nil

  defp resendable?(headers), do: headers["x-should-retry"] != "false"

  defp seconds(%{"retry-after" => value}) do
    case Float.parse(value) do
      {s, ""} when s >= 0 -> ceil(s)
      _ -> nil
    end
  end

  defp seconds(%{"x-ratelimit-reset" => value}) do
    case Integer.parse(value) do
      {at_ms, ""} -> max(ceil((at_ms - System.system_time(:millisecond)) / 1000), 0)
      _ -> nil
    end
  end

  defp seconds(_headers), do: nil

  defp error_of(body) do
    case Jason.decode(body) do
      {:ok, %{"error" => %{} = error}} -> error
      _ -> %{}
    end
  end

  defp metadata(%{"metadata" => %{} = metadata}), do: metadata
  defp metadata(_error), do: %{}
end
