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

      {:status, 200, _type}, acc ->
        acc

      :stop, acc ->
        {:halt, acc <> "|stopped"}
    end

    assert {:ok, "hello" <> rest} = Httpc.post("http://127.0.0.1:#{port}/", [], "{}", "", fun)
    assert String.ends_with?(rest, "|stopped")
    assert Task.await(server) == :closed
  end

  defp until_closed(socket) do
    case :gen_tcp.recv(socket, 0, 4_000) do
      {:ok, _more} -> until_closed(socket)
      {:error, reason} -> reason
    end
  end
end
