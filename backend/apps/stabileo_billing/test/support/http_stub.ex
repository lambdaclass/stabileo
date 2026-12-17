defmodule StabileoBilling.HttpStub do
  @moduledoc """
  Paddle's API in tests: each request is sent to the test process as `{:paddle_request, method,
  path, body}` and answered by the function the test put under `:paddle_stub` in its process, or
  404 when it set none.
  """

  @behaviour StabileoBilling.Http

  @impl true
  def request(method, url, headers, body) do
    path = URI.parse(url) |> then(&(&1.path <> if(&1.query, do: "?" <> &1.query, else: "")))
    send(self(), {:paddle_request, method, path, body, headers})

    case Process.get(:paddle_stub) do
      nil -> {:ok, 404, %{"error" => %{"code" => "not_found"}}}
      fun -> fun.(method, path, body)
    end
  end

  def put(fun), do: Process.put(:paddle_stub, fun)
end
