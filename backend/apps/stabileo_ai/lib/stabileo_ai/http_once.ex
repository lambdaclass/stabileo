defmodule StabileoAi.HttpOnce do
  @moduledoc """
  An HTTP/1.1 request on a connection of its own, sent once whatever happens to it. `:httpc` sends
  a request again when a connection it reuses drops, even halfway through the answer, and when a 503
  carries `Retry-After`: a generation would be paid twice, and an account's limit written twice.

  `fun` is folded over the answer as `StabileoAi.Upstream` describes. Options: `:connect_timeout`,
  `:idle_timeout` and `:timeout`, in milliseconds, `:cacerts`, the authorities it trusts instead of
  the system's, and `:stop`, the message on which `fun` gets `:stop`. One that came before the
  request was sent leaves it unsent: `{:error, :stopped, acc}`.
  """

  @type event ::
          {:status, pos_integer(), %{String.t() => String.t()}} | {:data, binary()} | :stop

  @type fold(acc) :: (event(), acc -> acc | {:halt, acc})

  @spec run(
          method :: String.t(),
          url :: String.t(),
          headers :: [{String.t(), String.t()}],
          body :: binary() | nil,
          opts :: keyword(),
          acc,
          fold(acc)
        ) :: {:ok, acc} | {:error, term(), acc}
        when acc: term()
  def run(method, url, headers, body, opts, acc, fun) do
    uri = URI.parse(url)
    scheme = scheme(uri.scheme)

    case Mint.HTTP.connect(scheme, uri.host, uri.port, connection(scheme, opts)) do
      {:ok, conn} ->
        try do
          ask(conn, {method, path(uri), headers, body}, opts, acc, fun)
        after
          release(conn)
        end

      {:error, reason} ->
        {:error, {:connect, reason}, acc}
    end
  end

  defp ask(conn, {method, path, headers, body}, opts, acc, fun) do
    call = %{
      conn: conn,
      socket: Mint.HTTP.get_socket(conn),
      fun: fun,
      status: nil,
      announced?: false,
      stop: Keyword.get(opts, :stop, make_ref()),
      idle_timeout: Keyword.fetch!(opts, :idle_timeout),
      deadline: now() + Keyword.fetch!(opts, :timeout)
    }

    with false <- stopped?(call.stop),
         {:ok, conn, _ref} <- Mint.HTTP.request(conn, method, path, headers, body) do
      read(%{call | conn: conn}, acc)
    else
      true -> {:error, :stopped, acc}
      {:error, _conn, reason} -> {:error, cause(reason), acc}
    end
  end

  defp stopped?(stop) do
    receive do
      ^stop -> true
    after
      0 -> false
    end
  end

  # An `after` of zero still takes a message already waiting, and a server that never pauses always
  # has one.
  defp read(call, acc),
    do: if(now() < call.deadline, do: read_next(call, acc), else: {:error, :timeout, acc})

  defp read_next(%{socket: socket, stop: stop} = call, acc) do
    receive do
      ^stop -> :stop |> call.fun.(acc) |> next(call, [])
      {_kind, ^socket} = message -> receive_part(call, message, acc)
      {_kind, ^socket, _data} = message -> receive_part(call, message, acc)
    after
      wait(call) -> {:error, :timeout, acc}
    end
  end

  defp receive_part(call, message, acc) do
    case Mint.HTTP.stream(call.conn, message) do
      {:ok, conn, responses} ->
        fold(responses, %{call | conn: conn}, acc)

      {:error, conn, reason, responses} ->
        fold(responses ++ [{:error, nil, reason}], %{call | conn: conn}, acc)
    end
  end

  defp fold([], call, acc), do: read(call, acc)
  defp fold([{:done, _ref} | _rest], _call, acc), do: {:ok, acc}
  defp fold([{:error, _ref, reason} | _rest], _call, acc), do: {:error, cause(reason), acc}

  defp fold([{:status, _ref, status} | rest], call, acc),
    do: fold(rest, %{call | status: status}, acc)

  defp fold([{:headers, _ref, headers} | rest], %{announced?: false, status: status} = call, acc)
       when status >= 200 do
    {:status, status, Map.new(headers)}
    |> call.fun.(acc)
    |> next(%{call | announced?: true}, rest)
  end

  defp fold([{:headers, _ref, _headers} | rest], call, acc), do: fold(rest, call, acc)

  defp fold([{:data, _ref, part} | rest], call, acc),
    do: {:data, part} |> call.fun.(acc) |> next(call, rest)

  defp next({:halt, acc}, _call, _rest), do: {:ok, acc}
  defp next(acc, call, rest), do: fold(rest, call, acc)

  defp wait(call), do: (call.deadline - now()) |> min(call.idle_timeout) |> max(0)

  defp cause(%Mint.TransportError{reason: reason}), do: reason
  defp cause(reason), do: reason

  # A message the socket had already delivered would reach whatever this process does next.
  defp release(conn) do
    socket = Mint.HTTP.get_socket(conn)
    {:ok, _conn} = Mint.HTTP.close(conn)
    flush(socket)
  end

  defp flush(socket) do
    receive do
      {_kind, ^socket} -> flush(socket)
      {_kind, ^socket, _data} -> flush(socket)
    after
      0 -> :ok
    end
  end

  defp connection(scheme, opts) do
    [
      protocols: [:http1],
      transport_opts:
        [timeout: Keyword.fetch!(opts, :connect_timeout), send_timeout: opts[:idle_timeout]] ++
          trust(scheme, opts)
    ]
  end

  # Mint adds the check that the certificate is of this host.
  defp trust(:https, opts),
    do: [verify: :verify_peer, cacerts: opts[:cacerts] || :public_key.cacerts_get()]

  defp trust(:http, _opts), do: []

  defp scheme("https"), do: :https
  defp scheme("http"), do: :http

  defp path(%URI{path: path, query: nil}), do: path || "/"
  defp path(%URI{path: path, query: query}), do: "#{path || "/"}?#{query}"

  defp now, do: System.monotonic_time(:millisecond)
end
