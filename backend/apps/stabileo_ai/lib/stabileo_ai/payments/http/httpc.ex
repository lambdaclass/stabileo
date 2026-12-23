defmodule StabileoAi.Payments.Http.Httpc do
  @moduledoc "`StabileoAi.Payments.Http` over Erlang's `:httpc`, with TLS peer verification."

  @behaviour StabileoAi.Payments.Http

  @impl true
  def request(:get, url, headers, _form) do
    :get
    |> :httpc.request({to_charlist(url), charlist_headers(headers)}, http_opts(),
      body_format: :binary
    )
    |> handle_response()
  end

  def request(:post, url, headers, form) do
    request =
      {to_charlist(url), charlist_headers(headers), ~c"application/x-www-form-urlencoded",
       URI.encode_query(form)}

    :post |> :httpc.request(request, http_opts(), body_format: :binary) |> handle_response()
  end

  defp handle_response({:ok, {{_version, status, _reason}, _headers, body}}) do
    case Jason.decode(body) do
      {:ok, decoded} -> {:ok, status, decoded}
      {:error, _} -> {:error, :invalid_response}
    end
  end

  defp handle_response({:error, reason}), do: {:error, {:request_failed, reason}}

  defp charlist_headers(headers),
    do: Enum.map(headers, fn {k, v} -> {to_charlist(k), to_charlist(v)} end)

  defp http_opts do
    [
      timeout: 30_000,
      connect_timeout: 10_000,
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
