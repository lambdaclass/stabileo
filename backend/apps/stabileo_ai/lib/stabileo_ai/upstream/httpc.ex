defmodule StabileoAi.Upstream.Httpc do
  @moduledoc "`StabileoAi.Upstream` over Erlang's `:httpc`, streaming the body to the caller."

  @behaviour StabileoAi.Upstream

  @request_timeout :timer.minutes(15)
  @idle_timeout :timer.minutes(5)
  @stop StabileoAi.InFlight.stop_message()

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
        continue(ref, fun.({:status, 200, content_type(headers)}, acc), fun)

      {:http, {^ref, :stream, part}} ->
        continue(ref, fun.({:data, part}, acc), fun)

      {:http, {^ref, :stream_end, _headers}} ->
        {:ok, acc}

      {:http, {^ref, {{_version, status, _reason}, headers, body}}} ->
        acc = unhalted(fun.({:status, status, content_type(headers)}, acc))
        {:ok, unhalted(fun.({:data, body}, acc))}

      {:http, {^ref, {:error, reason}}} ->
        {:error, reason, acc}

      @stop ->
        continue(ref, fun.(:stop, acc), fun)
    after
      @idle_timeout ->
        :httpc.cancel_request(ref)
        {:error, :timeout, acc}
    end
  end

  defp continue(ref, {:halt, acc}, _fun) do
    :httpc.cancel_request(ref)
    {:ok, acc}
  end

  defp continue(ref, acc, fun), do: receive_response(ref, acc, fun)

  defp unhalted({:halt, acc}), do: acc
  defp unhalted(acc), do: acc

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
