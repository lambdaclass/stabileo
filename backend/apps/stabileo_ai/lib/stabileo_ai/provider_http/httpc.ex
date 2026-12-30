defmodule StabileoAi.ProviderHttp.Httpc do
  @moduledoc "`StabileoAi.ProviderHttp` over Erlang's `:httpc`: no redirects, TLS verified, short waits."

  @behaviour StabileoAi.ProviderHttp

  @timeout_ms 8_000
  @connect_timeout_ms 4_000
  @largest_answer 256_000

  @impl true
  def request(method, url, headers, body) do
    method
    |> :httpc.request(message(url, headers, body), http_opts(), body_format: :binary)
    |> read()
  end

  defp message(url, headers, nil), do: {to_charlist(url), charlists(headers)}

  defp message(url, headers, body),
    do: {to_charlist(url), charlists(headers), ~c"application/json", Jason.encode!(body)}

  defp read({:ok, {{_version, _status, _reason}, _headers, body}})
       when byte_size(body) > @largest_answer,
       do: {:error, :invalid_answer}

  defp read({:ok, {{_version, status, _reason}, headers, body}}) do
    headers =
      for {name, value} <- headers, into: %{} do
        {name |> to_string() |> String.downcase(), to_string(value)}
      end

    case Jason.decode(body) do
      {:ok, decoded} -> {:ok, status, headers, decoded}
      {:error, _reason} when status in 200..299 -> {:error, :invalid_answer}
      {:error, _reason} -> {:ok, status, headers, nil}
    end
  end

  defp read({:error, :timeout}), do: {:error, :timeout}
  defp read({:error, _reason}), do: {:error, :connection}

  defp charlists(headers),
    do: Enum.map(headers, fn {k, v} -> {to_charlist(k), to_charlist(v)} end)

  defp http_opts do
    [
      timeout: @timeout_ms,
      connect_timeout: @connect_timeout_ms,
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
