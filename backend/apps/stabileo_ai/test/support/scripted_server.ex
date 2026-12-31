defmodule StabileoAi.ScriptedServer do
  @moduledoc """
  A TCP server that answers each request with the next bytes of its script and tells the test about
  every request it got, on connections kept open: what a client does by itself shows here.
  """

  import ExUnit.Callbacks, only: [start_supervised!: 2]

  @loopback {127, 0, 0, 1}

  @doc "An answer whose connection stays open, as OpenRouter's does."
  def answer(status, body, headers \\ ""),
    do: "HTTP/1.1 #{status} X\r\ncontent-length: #{byte_size(body)}\r\n#{headers}\r\n#{body}"

  @doc "The beginning of a streamed answer, which the script can then cut."
  def stream_start(part) do
    "HTTP/1.1 200 OK\r\ncontent-type: text/event-stream\r\ntransfer-encoding: chunked\r\n\r\n" <>
      "#{Integer.to_string(byte_size(part), 16)}\r\n#{part}\r\n"
  end

  @doc """
  The server's address. A step is the bytes to answer, `:drop` to hang up without a word,
  `{:cut, bytes}` to hang up after them, `{:flood, bytes, more}` to go on sending `more` as fast as
  it is read, or `:silence` to answer nothing. Out of steps, it answers `200 {}`.
  """
  def start(steps) do
    options = [:binary, active: false, reuseaddr: true, ip: @loopback]
    {:ok, listener} = :gen_tcp.listen(0, options)
    {:ok, port} = :inet.port(listener)
    test = self()

    script = start_supervised!({Agent, fn -> steps end}, id: make_ref())
    start_supervised!({Task, fn -> accept(listener, script, test) end}, id: make_ref())

    "http://127.0.0.1:#{port}/path"
  end

  @doc "How many requests arrived, counting any that comes within `wait_ms` of the last."
  def asked(wait_ms \\ 300, count \\ 0) do
    receive do
      {:asked, _request} -> asked(wait_ms, count + 1)
    after
      wait_ms -> count
    end
  end

  defp accept(listener, script, test) do
    {:ok, socket} = :gen_tcp.accept(listener)
    server = spawn_link(fn -> serve_when_given(socket, script, test) end)
    :ok = :gen_tcp.controlling_process(socket, server)
    send(server, :given)
    accept(listener, script, test)
  end

  defp serve_when_given(socket, script, test) do
    receive do: (:given -> serve(socket, script, test))
  end

  defp serve(socket, script, test) do
    with {:ok, request} <- :gen_tcp.recv(socket, 0) do
      send(test, {:asked, request})
      script |> Agent.get_and_update(&next/1) |> act(socket, script, test)
    end
  end

  defp next([]), do: {answer(200, "{}"), []}
  defp next([step | steps]), do: {step, steps}

  defp act(:drop, socket, _script, _test), do: :gen_tcp.close(socket)
  defp act(:silence, socket, script, test), do: serve(socket, script, test)

  defp act({:cut, bytes}, socket, _script, _test) do
    :ok = :gen_tcp.send(socket, bytes)
    Process.sleep(50)
    :gen_tcp.close(socket)
  end

  defp act({:flood, bytes, more}, socket, _script, _test) do
    :ok = :gen_tcp.send(socket, bytes)
    flood(socket, more)
  end

  defp act(bytes, socket, script, test) do
    :ok = :gen_tcp.send(socket, bytes)
    serve(socket, script, test)
  end

  defp flood(socket, more) do
    with :ok <- :gen_tcp.send(socket, more), do: flood(socket, more)
  end
end
