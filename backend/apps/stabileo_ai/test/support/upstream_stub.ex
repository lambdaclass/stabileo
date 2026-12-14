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
    Process.put(:ai_upstream_read, 0)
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
    case fun.({:status, status, content_type}, acc) do
      {:halt, acc} ->
        acc

      acc ->
        Enum.reduce_while(parts, acc, fn part, acc ->
          Process.put(:ai_upstream_read, Process.get(:ai_upstream_read, 0) + 1)

          case fun.({:data, part}, acc) do
            {:halt, acc} -> {:halt, acc}
            acc -> {:cont, acc}
          end
        end)
    end
  end

  @doc "How many parts of the body the caller read before it stopped."
  def parts_read, do: Process.get(:ai_upstream_read, 0)
end
