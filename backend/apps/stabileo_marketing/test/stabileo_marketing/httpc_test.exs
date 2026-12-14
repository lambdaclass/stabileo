defmodule StabileoMarketing.HttpClient.HttpcTest do
  use ExUnit.Case, async: true

  alias StabileoMarketing.HttpClient.Httpc

  defp response(status, headers, body), do: {:ok, {{~c"HTTP/1.1", status, ~c""}, headers, Jason.encode!(body)}}

  defp usage(entries), do: {~c"x-business-use-case-usage", to_charlist(Jason.encode!(%{"42" => entries}))}

  test "Meta's rate limit codes come back as rate limited, with the longest wait its usage header gives" do
    headers = [
      {~c"content-type", ~c"application/json"},
      usage([
        %{"type" => "ads_insights", "call_count" => 100, "estimated_time_to_regain_access" => 28},
        %{"type" => "ads_management", "call_count" => 3, "estimated_time_to_regain_access" => 0}
      ])
    ]

    for code <- [4, 17, 613, 80_000, 80_004] do
      body = %{"error" => %{"code" => code, "error_subcode" => 2_446_079, "message" => "Too many calls"}}
      assert Httpc.handle_response(response(400, headers, body)) == {:error, {:rate_limited, 28, "Too many calls"}}
    end
  end

  test "a rate limit without the header, or an HTTP 429, has no wait" do
    body = %{"error" => %{"code" => 80_000, "message" => "Too many calls"}}
    assert Httpc.handle_response(response(400, [], body)) == {:error, {:rate_limited, nil, "Too many calls"}}
    assert Httpc.handle_response(response(400, [usage([%{"type" => "ads_insights"}])], body)) == {:error, {:rate_limited, nil, "Too many calls"}}
    assert Httpc.handle_response(response(429, [], %{"error" => %{"message" => "Slow down"}})) == {:error, {:rate_limited, nil, "Slow down"}}
  end

  test "any other refusal keeps its status and message, and a success its body" do
    body = %{"error" => %{"code" => 100, "message" => "Unsupported get request"}}
    assert Httpc.handle_response(response(400, [], body)) == {:error, {:http_error, 400, "Unsupported get request"}}
    assert Httpc.handle_response({:ok, {{~c"HTTP/1.1", 502, ~c""}, [], "<html>bad gateway</html>"}}) == {:error, {:http_error, 502, "<html>bad gateway</html>"}}
    assert Httpc.handle_response(response(200, [], %{"data" => []})) == {:ok, %{"data" => []}}
    assert Httpc.handle_response({:error, :timeout}) == {:error, {:request_failed, :timeout}}
  end
end
