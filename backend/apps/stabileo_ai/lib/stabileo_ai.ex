defmodule StabileoAi do
  @moduledoc """
  Stabileo AI as a service: a metered proxy to the model providers, paid from a
  prepaid balance per account. See `specs/services/ai.md`.
  """

  alias StabileoAi.Models
  alias StabileoRepo.Features

  @base_urls %{
    "anthropic" => "https://api.anthropic.com",
    "openai" => "https://api.openai.com",
    "gemini" => "https://generativelanguage.googleapis.com/v1beta/openai"
  }

  def enabled?, do: Features.ai_service_enabled?()

  @doc "The providers this deployment holds a key for."
  def providers, do: Enum.filter(Models.providers(), &(api_key(&1) != nil))

  def api_key(provider), do: provider |> settings() |> Keyword.get(:api_key) |> presence()

  def base_url(provider),
    do: provider |> settings() |> Keyword.get(:base_url) |> presence() || @base_urls[provider]

  defp settings("anthropic"), do: Application.get_env(:stabileo_ai, :anthropic, [])
  defp settings("openai"), do: Application.get_env(:stabileo_ai, :openai, [])
  defp settings("gemini"), do: Application.get_env(:stabileo_ai, :gemini, [])

  defp presence(value) when is_binary(value), do: StabileoUtils.presence(value)
  defp presence(_value), do: nil
end
