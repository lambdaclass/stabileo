defmodule StabileoAi.Upstream.HttpcTest do
  use ExUnit.Case, async: true

  alias StabileoAi.InFlight
  alias StabileoAi.Upstream.Httpc

  test "asked to stop mid-stream, it drops the connection and answers what it had read" do
    {:ok, listener} =
      :gen_tcp.listen(0, [:binary, active: false, reuseaddr: true, ip: {127, 0, 0, 1}])

    {:ok, port} = :inet.port(listener)

    server =
      Task.async(fn ->
        {:ok, socket} = :gen_tcp.accept(listener)
        {:ok, _request} = :gen_tcp.recv(socket, 0)

        :gen_tcp.send(
          socket,
          "HTTP/1.1 200 OK\r\ncontent-type: text/event-stream\r\ntransfer-encoding: chunked\r\n\r\n5\r\nhello\r\n"
        )

        Process.sleep(50)
        :gen_tcp.send(socket, "1\r\n!\r\n")

        until_closed(socket)
      end)

    test_pid = self()

    fun = fn
      {:data, part}, acc ->
        send(test_pid, InFlight.stop_message())
        acc <> part

      {:status, 200, _headers}, acc ->
        acc

      :stop, acc ->
        {:halt, acc <> "|stopped"}
    end

    assert {:ok, "hello" <> rest} = Httpc.post("http://127.0.0.1:#{port}/", [], "{}", "", fun)
    assert String.ends_with?(rest, "|stopped")
    assert Task.await(server) == :closed
  end

  test "an answer that is not a 200 arrives with its headers, in lower case, and its whole body" do
    {:ok, listener} =
      :gen_tcp.listen(0, [:binary, active: false, reuseaddr: true, ip: {127, 0, 0, 1}])

    {:ok, port} = :inet.port(listener)

    Task.async(fn ->
      {:ok, socket} = :gen_tcp.accept(listener)
      {:ok, _request} = :gen_tcp.recv(socket, 0)

      :gen_tcp.send(
        socket,
        "HTTP/1.1 402 Payment Required\r\nContent-Type: application/json\r\nRetry-After: 7\r\ncontent-length: 2\r\n\r\n{}"
      )

      until_closed(socket)
    end)

    fun = fn event, acc -> [event | acc] end

    assert {:ok, [{:data, "{}"}, {:status, 402, headers}]} =
             Httpc.post("http://127.0.0.1:#{port}/", [], "{}", [], fun)

    assert headers["retry-after"] == "7"
    assert headers["content-type"] == "application/json"
  end

  defp until_closed(socket) do
    case :gen_tcp.recv(socket, 0, 4_000) do
      {:ok, _more} -> until_closed(socket)
      {:error, reason} -> reason
    end
  end
end
