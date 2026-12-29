defmodule StabileoAi do
  @moduledoc """
  Stabileo AI as a service: a metered proxy to OpenRouter, paid from a prepaid
  balance per account. See `specs/services/ai.md`.
  """

  alias StabileoRepo.{Features, Repo}
  alias StabileoRepo.Schemas.Feedback

  @base_url "https://openrouter.ai/api/v1"

  def enabled?, do: Features.ai_service_enabled?()

  @doc "Whether this deployment holds an OpenRouter key."
  def available?, do: api_key() != nil

  @doc "The account's request for balance that no admin has closed yet: feedback of kind `ai_tokens`."
  def open_balance_request(account_id), do: Repo.one(Feedback.open_ai_tokens(account_id))

  def api_key, do: settings() |> Keyword.get(:api_key) |> presence()

  def base_url, do: settings() |> Keyword.get(:base_url) |> presence() || @base_url

  defp settings, do: Application.get_env(:stabileo_ai, :openrouter, [])

  defp presence(value) when is_binary(value), do: StabileoUtils.presence(value)
  defp presence(_value), do: nil
end
