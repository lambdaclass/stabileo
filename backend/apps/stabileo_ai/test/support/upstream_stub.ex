defmodule StabileoAi.UpstreamStub do
  @moduledoc """
  `StabileoAi.Upstream` for tests. `stub/1` sets the answer for the calling
  process: `{:ok, status, content_type, parts}`, `{:cut, status, content_type,
  parts, reason}` for a body that breaks off, or `{:error, reason}`. Requests are
  read back with `requests/0`.
  """

  @behaviour StabileoAi.Upstream

  def stub(answer) do
    Process.put(:ai_upstream_answer, answer)
    Process.put(:ai_upstream_requests, [])
    :ok
  end

  def requests, do: Enum.reverse(Process.get(:ai_upstream_requests, []))

  @impl true
  def post(url, headers, body, acc, fun) do
    request = %{url: url, headers: Map.new(headers), body: Jason.decode!(body)}
    Process.put(:ai_upstream_requests, [request | Process.get(:ai_upstream_requests, [])])

    case Process.get(:ai_upstream_answer) do
      {:ok, status, content_type, parts} ->
        {:ok, deliver(status, content_type, parts, acc, fun)}

      {:cut, status, content_type, parts, reason} ->
        {:error, reason, deliver(status, content_type, parts, acc, fun)}

      {:error, reason} ->
        {:error, reason, acc}

      nil ->
        {:error, :unstubbed, acc}
    end
  end

  defp deliver(status, content_type, parts, acc, fun) do
    acc = fun.({:status, status, content_type}, acc)
    Enum.reduce(parts, acc, &fun.({:data, &1}, &2))
  end
end
