defmodule StabileoAi.Models do
  @moduledoc "The OpenRouter models staff can run the service on."

  alias StabileoAuth.AdminAudit
  alias StabileoRepo.Features
  alias StabileoRepo.Schemas.Account

  @models ~w(
    anthropic/claude-opus-5.5
    anthropic/claude-sonnet-5.5
    anthropic/claude-haiku-5.5
    openai/gpt-6-astra
  )
  @default "anthropic/claude-opus-5.5"
  @dearest_nanos %{
    "anthropic/claude-opus-5.5" => {8_000, 20_000},
    "anthropic/claude-sonnet-5.5" => {4_000, 10_000},
    "anthropic/claude-haiku-5.5" => {1_000, 2_500},
    "openai/gpt-6-astra" => {25_000, 75_000}
  }
  @max_output_tokens 64_000

  def all, do: @models

  @doc "The model every request runs on: the one staff chose, else the default."
  def active do
    chosen = Features.ai_model()
    if chosen in @models, do: chosen, else: @default
  end

  @doc "Records the choice in the admin history. A model off the list is a validation error."
  def choose(%Account{} = admin, model) do
    if is_binary(model) and model in @models,
      do: AdminAudit.run(admin, "ai.model", fn -> record(model) end),
      else: {:error, {:validation, %{"model" => ["is not offered"]}}}
  end

  defp record(model) do
    with {:ok, _setting} <- Features.set_ai_model(model) do
      {:ok, model, {"settings", "ai_model"}, %{model: model}}
    end
  end

  @doc """
  The dearest input and output prices OpenRouter lists for a model (long prompts and one-hour cache
  writes included), in nano-dollars per token. Read from its public price list on 2026-12-23.
  """
  def dearest_price(model), do: Map.fetch!(@dearest_nanos, model)

  def max_output_tokens, do: @max_output_tokens
end
