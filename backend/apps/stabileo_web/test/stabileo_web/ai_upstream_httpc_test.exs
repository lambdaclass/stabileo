defmodule StabileoWeb.AiUpstreamHttpcTest do
  use ExUnit.Case, async: true

  alias StabileoAi.Upstream.Httpc

  defmodule Provider do
    @moduledoc false
    import Plug.Conn

    def init(opts), do: opts

    def call(%Plug.Conn{request_path: "/stream"} = conn, _opts) do
      {:ok, body, conn} = read_body(conn)
      conn = conn |> put_resp_content_type("text/event-stream") |> send_chunked(200)
      {:ok, conn} = chunk(conn, "data: first #{get_req_header(conn, "x-api-key")}\n\n")
      {:ok, conn} = chunk(conn, "data: echo #{body}\n\n")
      {:ok, conn} = chunk(conn, "data: last\n\n")
      conn
    end

    def call(%Plug.Conn{request_path: "/overloaded"} = conn, _opts) do
      conn |> put_resp_content_type("application/json") |> send_resp(503, ~s({"type":"error"}))
    end
  end

  setup do
    server =
      start_supervised!({Bandit, plug: Provider, port: 0, ip: {127, 0, 0, 1}, startup_log: false})

    {:ok, {_ip, port}} = ThousandIsland.listener_info(server)
    %{url: "http://127.0.0.1:#{port}"}
  end

  defp collect(event, acc), do: [event | acc]

  test "a streamed answer arrives as its status and then its parts, in order", %{url: url} do
    assert {:ok, events} =
             Httpc.post(url <> "/stream", [{"x-api-key", "k-1"}], ~s({"a":1}), [], &collect/2)

    assert [{:status, 200, %{"content-type" => content_type}} | parts] = Enum.reverse(events)
    assert content_type =~ "text/event-stream"
    assert Enum.all?(parts, &match?({:data, _}, &1))

    assert Enum.map_join(parts, fn {:data, part} -> part end) ==
             ~s(data: first k-1\n\ndata: echo {"a":1}\n\ndata: last\n\n)
  end

  test "an error answer arrives with its status and whole body", %{url: url} do
    assert {:ok, events} = Httpc.post(url <> "/overloaded", [], "{}", [], &collect/2)

    assert [{:status, 503, %{"content-type" => content_type}}, {:data, body}] =
             Enum.reverse(events)

    assert content_type =~ "application/json"
    assert body == ~s({"type":"error"})
  end

  test "an unreachable provider is an error that keeps what was collected" do
    assert {:error, _reason, :kept} =
             Httpc.post("http://127.0.0.1:1/stream", [], "{}", :kept, &collect/2)
  end
end
