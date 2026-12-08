defmodule StabileoAuth.Autoresearch.HttpClient.Httpc do
  @moduledoc """
  `StabileoAuth.Autoresearch.HttpClient` over Erlang `:httpc` with strict TLS
  peer verification and no redirects.
  """

  @behaviour StabileoAuth.Autoresearch.HttpClient

  @timeout 15_000
  @connect_timeout 8_000

  @impl true
  def get_json(url, headers) do
    request = {to_charlist(url), charlist_headers(headers)}

    case :httpc.request(:get, request, http_opts(), body_format: :binary) do
      {:ok, {{_version, status, _reason}, _resp_headers, body}} ->
        decoded =
          case Jason.decode(body) do
            {:ok, map} -> map
            {:error, _} -> %{"raw" => String.slice(body, 0, 200)}
          end

        {:ok, status, decoded}

      {:error, reason} ->
        {:error, {:request_failed, reason}}
    end
  end

  defp charlist_headers(headers) do
    Enum.map(headers, fn {k, v} -> {to_charlist(k), to_charlist(v)} end)
  end

  defp http_opts do
    [
      timeout: @timeout,
      connect_timeout: @connect_timeout,
      autoredirect: false,
      ssl: [
        verify: :verify_peer,
        cacerts: :public_key.cacerts_get(),
        depth: 3,
        customize_hostname_check: [match_fun: :public_key.pkix_verify_hostname_match_fun(:https)]
      ]
    ]
  end
end
