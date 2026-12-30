defmodule StabileoAi.Monitor.Peer do
  @moduledoc """
  Reading staging's figures from production. It goes one way, over HTTPS to the one address this
  server was configured with, with a credential that opens nothing else. Staging answers from its
  own readings; its key never leaves it, and production's never goes there.
  """

  alias StabileoAi.{Monitor, ProviderFailure, ProviderHttp}
  alias StabileoAi.Monitor.Card
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.AiProviderMonitor

  @environment "staging"

  def environment, do: @environment

  def configured?, do: Monitor.environment() == "production" and url() != nil and token() != nil

  @spec fetch() :: {:ok, map()} | {:error, String.t()}
  def fetch do
    case ProviderHttp.request(:get, url(), [{"authorization", "Bearer " <> token()}]) do
      {:ok, 200, _headers, %{"data" => data}} -> read(data)
      {:ok, 200, _headers, _body} -> {:error, "invalid_answer"}
      {:ok, status, _headers, _body} when status in [401, 403, 404] -> {:error, "credential"}
      {:ok, _status, _headers, _body} -> {:error, "provider_error"}
      {:error, :invalid_answer} -> {:error, "invalid_answer"}
      {:error, reason} -> {:error, ProviderFailure.unreachable(reason).category}
    end
  end

  @doc "Which environment is read from here and since when it has said nothing, or nil."
  def since do
    with true <- configured?(),
         %AiProviderMonitor{} = peer <- Repo.get_by(AiProviderMonitor, environment: @environment) do
      %{environment: @environment, since: peer.last_ok_at || peer.inserted_at}
    else
      _ -> nil
    end
  end

  defp read(data) do
    case Card.parse(data, @environment) do
      {:ok, card} -> {:ok, card}
      :error -> {:error, "invalid_answer"}
    end
  end

  defp url, do: Monitor.https(Monitor.config(:peer_url))
  defp token, do: Monitor.config(:peer_token)
end
