defmodule StabileoBilling.Http.Httpc do
  @moduledoc "`StabileoBilling.Http` over Erlang's `:httpc`, with TLS peer verification."

  @behaviour StabileoBilling.Http

  @impl true
  def request(method, url, headers, body) do
    headers = Enum.map(headers, fn {k, v} -> {to_charlist(k), to_charlist(v)} end)

    request =
      case body do
        nil -> {to_charlist(url), headers}
        map -> {to_charlist(url), headers, ~c"application/json", Jason.encode!(map)}
      end

    method |> :httpc.request(request, http_opts(), body_format: :binary) |> handle()
  end

  defp handle({:ok, {{_version, status, _reason}, _headers, ""}}), do: {:ok, status, %{}}

  defp handle({:ok, {{_version, status, _reason}, _headers, body}}) do
    case Jason.decode(body) do
      {:ok, decoded} -> {:ok, status, decoded}
      {:error, _} -> {:error, :invalid_response}
    end
  end

  defp handle({:error, reason}), do: {:error, {:request_failed, reason}}

  defp http_opts do
    [
      timeout: 15_000,
      connect_timeout: 5_000,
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
