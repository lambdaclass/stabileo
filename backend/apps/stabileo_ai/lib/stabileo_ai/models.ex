defmodule StabileoAi.Models do
  @moduledoc """
  The models the service offers and what each provider charges for them, in
  micro-dollars per million tokens.
  """

  alias StabileoAuth.AdminAudit
  alias StabileoRepo.Features
  alias StabileoRepo.Schemas.Account

  @models %{
    "anthropic" => %{
      "claude-opus-5-5" => %{
        input: 4_000_000,
        cached_input: 200_000,
        cache_write: 5_000_000,
        output: 20_000_000
      },
      "claude-sonnet-5-5" => %{
        input: 2_000_000,
        cached_input: 100_000,
        cache_write: 2_500_000,
        output: 10_000_000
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
  @defaults %{
    "anthropic" => "claude-opus-5-5",
    "gemini" => "gemini-4-neon",
    "openai" => "gpt-6-astra"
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

  @doc "The model the service runs a provider's requests on: the one staff chose, else the default."
  def active(provider) do
    chosen = Features.ai_model(provider)
    if chosen in models(provider), do: chosen, else: Map.get(@defaults, provider)
  end

  @doc "Records the choice in the admin history. A model off the provider's list is a validation error."
  def choose(%Account{} = admin, provider, model) do
    if is_binary(model) and model in models(provider),
      do: AdminAudit.run(admin, "ai.model", fn -> record(provider, model) end),
      else: {:error, {:validation, %{"model" => ["is not offered"]}}}
  end

  defp record(provider, model) do
    with {:ok, _setting} <- Features.set_ai_model(provider, model) do
      {:ok, model, {"settings", "ai_model"}, %{provider: provider, model: model}}
    end
  end

  def max_output_tokens, do: @max_output_tokens
end
