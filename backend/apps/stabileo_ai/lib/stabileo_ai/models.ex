defmodule StabileoAi.Models do
  @moduledoc """
  The models the service offers and what each provider charges for them, in
  micro-dollars per million tokens.
  """

  @models %{
    "anthropic" => %{
      "claude-opus-5-5" => %{
        input: 4_000_000,
        cached_input: 200_000,
        cache_write: 5_000_000,
        output: 20_000_000
      }
    },
    "gemini" => %{
      "gemini-4-neon" => %{
        input: 3_000_000,
        cached_input: 150_000,
        cache_write: 3_000_000,
        output: 15_000_000
      }
    },
    "openai" => %{
      "gpt-6-astra" => %{
        input: 10_000_000,
        cached_input: 1_000_000,
        cache_write: 10_000_000,
        output: 50_000_000
      }
    }
  }
  @max_output_tokens 64_000

  def providers, do: @models |> Map.keys() |> Enum.sort()

  def models(provider), do: @models |> Map.get(provider, %{}) |> Map.keys() |> Enum.sort()

  def prices(provider, model) do
    case @models do
      %{^provider => %{^model => prices}} -> {:ok, prices}
      _ -> :error
    end
  end

  def max_output_tokens, do: @max_output_tokens
end
