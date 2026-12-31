defmodule StabileoAi.Limits.Target do
  @moduledoc """
  The one key whose limit this server may change: the one it runs on. The only module that touches
  the credential for it, and it can do two things with it: read that key and set its limit.

  The address comes from the server's configuration and never from a request. It is either
  OpenRouter's own, or a go-between that can do nothing else, for when no OpenRouter credential is
  narrow enough. The go-between answers `GET` and `PATCH {"limit": dollars}` as OpenRouter does.
  """

  alias StabileoAi.{Limits, Monitor, ProviderFailure, ProviderHttp, ProviderKey}

  @hash ~r/^[A-Za-z0-9_-]{16,128}$/

  def configured?, do: target() != nil

  @doc "`gateway`, `openrouter` or nil."
  def via do
    case target() do
      {via, _url, _credential} -> via
      nil -> nil
    end
  end

  @spec read() :: {:ok, ProviderKey.t()} | {:error, term()}
  def read do
    case target() do
      {_via, url, credential} -> ProviderKey.fetch(url, credential)
      nil -> {:error, :not_configured}
    end
  end

  @doc """
  Sends the limit once. `:unknown` is no answer, or one that does not say whether it was made: only
  reading the key tells.
  """
  @spec set(pos_integer()) :: :sent | :unknown | {:refused, String.t()}
  def set(micros) when is_integer(micros) and micros > 0 do
    {_via, url, credential} = target()

    case ProviderHttp.request(:patch, url, [{"authorization", "Bearer " <> credential}], %{
           limit: dollars(micros)
         }) do
      {:ok, 200, _headers, _body} -> :sent
      {:ok, 409, _headers, _body} -> {:refused, "conflict"}
      {:ok, 429, _headers, _body} -> {:refused, "rate_limited"}
      {:ok, status, headers, body} when status in 400..499 -> refused(status, headers, body)
      _ -> :unknown
    end
  end

  defp refused(408, _headers, _body), do: :unknown

  defp refused(status, _headers, _body) when status in [401, 403, 404],
    do: {:refused, "credential"}

  defp refused(status, headers, body),
    do: {:refused, ProviderFailure.classify(status, headers, Jason.encode!(body)).category}

  defp dollars(micros) when rem(micros, 1_000_000) == 0, do: div(micros, 1_000_000)
  defp dollars(micros), do: Float.round(micros / 1_000_000, 2)

  defp target do
    gateway() || openrouter()
  end

  defp gateway do
    url = Monitor.https(Limits.config(:gateway_url))
    token = Limits.config(:gateway_token)
    if url && token, do: {"gateway", url, token}
  end

  defp openrouter do
    credential = Limits.config(:credential)
    hash = Limits.config(:key_hash)

    if credential && hash && hash =~ @hash,
      do: {"openrouter", StabileoAi.base_url() <> "/keys/" <> hash, credential}
  end
end
