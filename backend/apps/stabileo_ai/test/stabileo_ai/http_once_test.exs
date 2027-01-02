defmodule StabileoAi.HttpOnceTest do
  use ExUnit.Case, async: true

  alias StabileoAi.{HttpOnce, ScriptedServer}

  @waits [connect_timeout: 2_000, idle_timeout: 2_000, timeout: 4_000]

  defp run(url, opts \\ []) do
    HttpOnce.run("GET", url, [{"x-key", "k"}], nil, Keyword.merge(@waits, opts), [], fn e, acc ->
      acc ++ [e]
    end)
  end

  test "asks for the path with its query, on a connection it closes" do
    url = ScriptedServer.start([])
    assert {:ok, [{:status, 200, _headers}, {:data, "{}"}]} = run(url <> "?id=gen-1")
    assert_received {:asked, "GET /path?id=gen-1 HTTP/1.1\r\n" <> headers}
    assert headers =~ "x-key: k\r\n"
  end

  test "gives up on a server that says nothing, and on one that never ends" do
    assert {:error, :timeout, []} = run(ScriptedServer.start([:silence]), idle_timeout: 100)

    endless = ScriptedServer.stream_start("on")

    assert {:error, :timeout, [{:status, 200, _headers}, {:data, "on"}]} =
             run(ScriptedServer.start([endless]), timeout: 200)
  end

  test "gives up at its deadline on a server that never pauses, faster than it is read" do
    more = "10000\r\n#{String.duplicate("a", 65_536)}\r\n"
    url = ScriptedServer.start([{:flood, ScriptedServer.stream_start("on"), more}])
    started = System.monotonic_time(:millisecond)

    slow = fn _event, _acc -> Process.sleep(5) end
    waits = [connect_timeout: 2_000, idle_timeout: 2_000, timeout: 200]

    assert {:error, :timeout, _acc} = HttpOnce.run("GET", url, [], nil, waits, nil, slow)
    assert System.monotonic_time(:millisecond) - started < 2_000
  end

  test "asked to stop before it sends, it sends nothing" do
    url = ScriptedServer.start([])
    send(self(), :stop_now)

    assert {:error, :stopped, []} = run(url, stop: :stop_now)
    assert ScriptedServer.asked() == 0
  end

  test "an answer that promised more than it sent is cut, not complete" do
    short = "HTTP/1.1 200 X\r\ncontent-length: 10\r\n\r\nhalf"

    assert {:error, :closed, [{:status, 200, _headers}, {:data, "half"}]} =
             run(ScriptedServer.start([{:cut, short}]))
  end

  test "an early hint is not the answer" do
    hinted = "HTTP/1.1 103 Early Hints\r\nlink: </a>\r\n\r\n" <> ScriptedServer.answer(404, "no")
    assert {:ok, [{:status, 404, headers}, {:data, "no"}]} = run(ScriptedServer.start([hinted]))
    refute Map.has_key?(headers, "link")
  end

  describe "over TLS, before saying anything to the server" do
    @describetag capture_log: true

    defp certified(name) do
      names = {:Extension, {2, 5, 29, 17}, false, [dNSName: to_charlist(name)]}
      signed = [digest: :sha256, key: {:namedCurve, :secp256r1}]
      chain = %{root: signed, intermediates: [], peer: [extensions: [names]] ++ signed}

      %{server_config: server, client_config: client} =
        :public_key.pkix_test_data(%{server_chain: chain, client_chain: chain})

      {:ok, listener} = :ssl.listen(0, [active: false, ip: {127, 0, 0, 1}] ++ server)
      {:ok, {_ip, port}} = :ssl.sockname(listener)
      test = self()

      start_supervised!(
        {Task,
         fn ->
           {:ok, socket} = :ssl.transport_accept(listener)
           shaken = :ssl.handshake(socket, 2_000)
           send(test, {:handshake, elem(shaken, 0)})

           with {:ok, socket} <- shaken,
                {:ok, _request} <- :ssl.recv(socket, 0, 2_000),
                do: :ssl.send(socket, ScriptedServer.answer(200, "{}"))
         end}
      )

      %{url: "https://localhost:#{port}/key", authorities: client[:cacerts]}
    end

    test "it takes a certificate of that name, signed by an authority it trusts" do
      %{url: url, authorities: authorities} = certified("localhost")

      assert {:ok, [{:status, 200, _headers}, {:data, "{}"}]} = run(url, cacerts: authorities)
    end

    test "it refuses one that authority signed for another name" do
      %{url: url, authorities: authorities} = certified("openrouter.example")

      assert {:error, {:connect, %Mint.TransportError{reason: {:tls_alert, {_alert, why}}}}, []} =
               run(url, cacerts: authorities)

      assert to_string(why) =~ "hostname_check_failed"
      assert_receive {:handshake, :error}, 2_000
    end

    test "it refuses one that nobody it trusts has signed" do
      %{url: url} = certified("localhost")

      assert {:error, {:connect, %Mint.TransportError{reason: {:tls_alert, {:unknown_ca, _}}}},
              []} = run(url)

      assert_receive {:handshake, :error}, 2_000
    end
  end
end
