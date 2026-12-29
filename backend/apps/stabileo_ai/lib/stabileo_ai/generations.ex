defmodule StabileoAi.Generations do
  @moduledoc """
  What OpenRouter reports about one generation after the fact: its cost in dollars and its token
  counts, read from `GET /generation?id=`. A request cut before its answer carried the cost is
  charged from here. The report can take some seconds to appear, so a missing one is `:not_ready`.

  Swapped in tests through `config :stabileo_ai, StabileoAi.Generations.Http`.
  """

  @micros_per_dollar 1_000_000

  @type report :: %{
          cost_micros: non_neg_integer(),
          input_tokens: non_neg_integer(),
          cached_input_tokens: non_neg_integer(),
          output_tokens: non_neg_integer()
        }

  @spec fetch(String.t()) :: {:ok, report()} | {:error, :not_ready | term()}
  def fetch(generation_id) do
    with {:ok, api_key} <- api_key() do
      url = StabileoAi.base_url() <> "/generation?" <> URI.encode_query(id: generation_id)

      case http().get(url, [{"authorization", "Bearer " <> api_key}]) do
        {:ok, 200, %{"data" => %{"total_cost" => cost} = data}} when is_number(cost) ->
          {:ok, report(data)}

        {:ok, status, _body} when status in [200, 404] ->
          {:error, :not_ready}

        {:ok, status, _body} ->
          {:error, {:status, status}}

        {:error, reason} ->
          {:error, reason}
      end
    end
  end

  defp report(data) do
    cached = count(data["native_tokens_cached"])

    %{
      cost_micros: micros(data["total_cost"]),
      input_tokens: max(count(data["tokens_prompt"]) - cached, 0),
      cached_input_tokens: cached,
      output_tokens: count(data["tokens_completion"])
    }
  end

  defp micros(cost) when is_integer(cost) and cost > 0, do: cost * @micros_per_dollar

  defp micros(cost) when is_float(cost) and cost > 0 do
    cost
    |> Decimal.from_float()
    |> Decimal.mult(@micros_per_dollar)
    |> Decimal.round(0, :ceiling)
    |> Decimal.to_integer()
  end

  defp micros(_cost), do: 0

  defp count(n) when is_integer(n) and n > 0, do: n
  defp count(_n), do: 0

  defp api_key do
    case StabileoAi.api_key() do
      nil -> {:error, :ai_provider_unavailable}
      key -> {:ok, key}
    end
  end

  defp http,
    do:
      Application.get_env(:stabileo_ai, StabileoAi.Generations.Http, StabileoAi.Generations.Httpc)
end
