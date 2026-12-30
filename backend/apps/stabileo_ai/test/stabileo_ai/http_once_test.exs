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

  @tag capture_log: true
  test "says nothing to a server whose certificate nobody it trusts has signed" do
    chain = %{root: [], intermediates: [], peer: []}

    %{server_config: server} =
      :public_key.pkix_test_data(%{server_chain: chain, client_chain: chain})

    {:ok, listener} = :ssl.listen(0, [active: false, ip: {127, 0, 0, 1}] ++ server)
    {:ok, {_ip, port}} = :ssl.sockname(listener)
    test = self()

    start_supervised!(
      {Task,
       fn ->
         {:ok, socket} = :ssl.transport_accept(listener)
         send(test, {:handshake, :ssl.handshake(socket, 2_000)})
       end}
    )

    assert {:error, {:connect, %Mint.TransportError{reason: {:tls_alert, _why}}}, []} =
             run("https://localhost:#{port}/key")

    assert_receive {:handshake, {:error, _reason}}, 2_000
  end
end
