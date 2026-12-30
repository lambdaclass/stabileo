defmodule StabileoAi.ProviderHttp.DirectTest do
  use ExUnit.Case, async: true

  alias StabileoAi.ProviderHttp.Direct
  alias StabileoAi.ScriptedServer

  defp server(answer), do: ScriptedServer.start([answer])
  defp answer(status, body, extra \\ ""), do: ScriptedServer.answer(status, body, extra)

  test "sends the credential and reads JSON with its headers in lower case" do
    url = server(answer(429, ~s({"error":{}}), "Retry-After: 7\r\n"))

    assert {:ok, 429, %{"retry-after" => "7"}, %{"error" => %{}}} =
             Direct.request(:get, url, [{"authorization", "Bearer one"}], nil)

    assert_received {:asked, "GET /path HTTP/1.1\r\n" <> headers}
    assert headers =~ ~r/authorization: Bearer one/i
  end

  test "sends a change as JSON" do
    url = server(answer(200, "{}"))
    assert {:ok, 200, _headers, %{}} = Direct.request(:patch, url, [], %{limit: 300})
    assert_received {:asked, "PATCH /path HTTP/1.1\r\n" <> request}
    assert request =~ ~r/content-type: application\/json/i
    assert String.ends_with?(request, ~s(\r\n\r\n{"limit":300}))
  end

  for {name, step} <- [
        {"hangs up without a word", :drop},
        {"hangs up halfway", {:cut, "HTTP/1.1 200 X\r\ncontent-length: 9\r\n\r\n{"}}
      ] do
    @step step
    test "a change is sent once to a server that #{name}, after one it answered" do
      url = ScriptedServer.start([answer(200, "{}"), @step])
      assert {:ok, 200, _headers, %{}} = Direct.request(:patch, url, [], %{limit: 300})
      assert {:error, :connection} = Direct.request(:patch, url, [], %{limit: 320})
      assert ScriptedServer.asked() == 2
    end
  end

  test "a change told to come back later is answered so, not sent again" do
    url = ScriptedServer.start([answer(200, "{}"), answer(503, "{}", "Retry-After: 1\r\n")])
    assert {:ok, 200, _headers, %{}} = Direct.request(:patch, url, [], %{limit: 300})

    assert {:ok, 503, %{"retry-after" => "1"}, %{}} =
             Direct.request(:patch, url, [], %{limit: 320})

    assert ScriptedServer.asked(1_300) == 2
  end

  test "never follows a redirect, which would take the credential elsewhere" do
    url = server(answer(302, "", "location: http://127.0.0.1:1/other\r\n"))
    assert {:ok, 302, _headers, nil} = Direct.request(:get, url, [], nil)
    assert ScriptedServer.asked() == 1
  end

  test "an error that is not JSON is still an error, and an answer that is not JSON is not one" do
    assert {:ok, 503, _headers, nil} =
             Direct.request(:get, server(answer(503, "<html>")), [], nil)

    assert {:error, :invalid_answer} = Direct.request(:get, server(answer(200, "OK")), [], nil)
  end

  test "a huge answer is not read, and keeps its status when it is an error" do
    huge = Jason.encode!(%{a: String.duplicate("x", 300_000)})
    assert {:ok, 500, _headers, nil} = Direct.request(:get, server(answer(500, huge)), [], nil)
    assert {:error, :invalid_answer} = Direct.request(:get, server(answer(200, huge)), [], nil)
  end

  test "nobody at the address is a connection failure" do
    assert Direct.request(:get, "http://127.0.0.1:1/key", [], nil) == {:error, :connection}
  end
end
