defmodule StabileoAi.Upstream.Httpc do
  @moduledoc "`StabileoAi.Upstream` over Erlang's `:httpc`, streaming the body to the caller."

  @behaviour StabileoAi.Upstream

  @request_timeout :timer.minutes(15)
  @idle_timeout :timer.minutes(5)

  @impl true
  def post(url, headers, body, acc, fun) do
    request = {to_charlist(url), charlist_headers(headers), ~c"application/json", body}

    case :httpc.request(:post, request, http_opts(),
           sync: false,
           stream: :self,
           body_format: :binary
         ) do
      {:ok, ref} -> receive_response(ref, acc, fun)
      {:error, reason} -> {:error, reason, acc}
    end
  end

  defp receive_response(ref, acc, fun) do
    receive do
      # :httpc streams only 200 and 206 answers; any other status arrives whole, two clauses below.
      {:http, {^ref, :stream_start, headers}} ->
        receive_response(ref, fun.({:status, 200, content_type(headers)}, acc), fun)

      {:http, {^ref, :stream, part}} ->
        receive_response(ref, fun.({:data, part}, acc), fun)

      {:http, {^ref, :stream_end, _headers}} ->
        {:ok, acc}

      {:http, {^ref, {{_version, status, _reason}, headers, body}}} ->
        acc = fun.({:status, status, content_type(headers)}, acc)
        {:ok, fun.({:data, body}, acc)}

      {:http, {^ref, {:error, reason}}} ->
        {:error, reason, acc}
    after
      @idle_timeout ->
        :httpc.cancel_request(ref)
        {:error, :timeout, acc}
    end
  end

  defp content_type(headers) do
    case List.keyfind(headers, ~c"content-type", 0) do
      {_name, value} -> to_string(value)
      nil -> "application/json"
    end
  end

  defp charlist_headers(headers),
    do: Enum.map(headers, fn {k, v} -> {to_charlist(k), to_charlist(v)} end)

  defp http_opts do
    [
      timeout: @request_timeout,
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
