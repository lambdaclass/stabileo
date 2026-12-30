defmodule StabileoAi.Recovery do
  @moduledoc """
  Whether a limit that refused a request has room again, checked before the one retry the server
  makes on its own. When a person authorised raising the key's limit, this is where it saves the
  request that ran into it. What it cannot check counts as not recovered.
  """

  require Logger

  alias StabileoAi.Limits.Raise
  alias StabileoAi.{ProviderFailure, ProviderKey}
  alias StabileoUtils.RateLimit

  @checked ~w(key_limit org_budget)
  # OpenRouter answers 64 readings of a key per minute for the whole server.
  @checks_per_minute 20

  def recovered?(%ProviderFailure{category: category}) when category in @checked do
    with :ok <- RateLimit.hit("ai_provider_recovery", "key", @checks_per_minute, 60_000),
         {:ok, key} <- ProviderKey.fetch() do
      ProviderKey.room?(key) or (category == "key_limit" and raised?(key))
    else
      _ -> false
    end
  end

  def recovered?(%ProviderFailure{}), do: false

  defp raised?(key) do
    Raise.rescue_request(key)
  rescue
    error ->
      Logger.error("The limit could not be raised for a request: #{inspect(error.__struct__)}")
      false
  end
end
