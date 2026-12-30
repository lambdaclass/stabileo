defmodule StabileoAi.Upstream.DirectTest do
  use ExUnit.Case, async: true

  alias StabileoAi.{InFlight, ScriptedServer}
  alias StabileoAi.Upstream.Direct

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

    assert {:ok, "hello" <> rest} = Direct.post("http://127.0.0.1:#{port}/", [], "{}", "", fun)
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
             Direct.post("http://127.0.0.1:#{port}/", [], "{}", [], fun)

    assert headers["retry-after"] == "7"
    assert headers["content-type"] == "application/json"
  end

  describe "a generation is asked for once, after an answered request to the same server" do
    setup do
      %{collect: fn event, acc -> acc ++ [event] end}
    end

    defp after_an_answered_one(step, collect) do
      url = ScriptedServer.start([ScriptedServer.answer(200, "{}"), step])

      assert {:ok, [{:status, 200, _headers}, {:data, "{}"}]} =
               Direct.post(url, [], "{}", [], collect)

      Direct.post(url, [], "{}", [], collect)
    end

    test "when the connection drops before the answer", %{collect: collect} do
      assert {:error, :closed, []} = after_an_answered_one(:drop, collect)
      assert ScriptedServer.asked() == 2
    end

    test "when it drops halfway through, keeping what had arrived", %{collect: collect} do
      cut = {:cut, ScriptedServer.stream_start("half")}

      assert {:error, :closed, [{:status, 200, _headers}, {:data, "half"}]} =
               after_an_answered_one(cut, collect)

      assert ScriptedServer.asked() == 2
    end

    test "when it is told to come back later, which is the caller's to decide", %{
      collect: collect
    } do
      later = ScriptedServer.answer(503, "{}", "Retry-After: 1\r\n")

      assert {:ok, [{:status, 503, %{"retry-after" => "1"}}, {:data, "{}"}]} =
               after_an_answered_one(later, collect)

      assert ScriptedServer.asked(1_300) == 2
    end
  end

  test "nothing of the call is left in the caller's mailbox" do
    url = ScriptedServer.start([ScriptedServer.stream_start("one") <> "3\r\ntwo\r\n"])
    halt = fn event, acc -> {:halt, [event | acc]} end

    assert {:ok, [{:status, 200, _headers}]} = Direct.post(url, [], "{}", [], halt)
    assert ScriptedServer.asked() == 1
    refute_receive _anything, 100
  end

  defp until_closed(socket) do
    case :gen_tcp.recv(socket, 0, 4_000) do
      {:ok, _more} -> until_closed(socket)
      {:error, reason} -> reason
    end
  end
end
