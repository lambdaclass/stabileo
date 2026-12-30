defmodule StabileoAi.UpstreamStub do
  @moduledoc """
  `StabileoAi.Upstream` for tests. `stub/1` sets the answer for the calling
  process: `{:ok, status, content_type, parts}`, `{:cut, status, content_type,
  parts, reason}` for a body that breaks off, `{:held, status, content_type, parts}` for one that
  sends those parts and then nothing until the caller is asked to stop, or `{:error, reason}`. A map
  of headers can stand for the content type. `stub_each/1` takes one answer per call, the last one
  repeating. Requests are read back with `requests/0`.
  """

  @behaviour StabileoAi.Upstream

  def stub(answer), do: stub_each([answer])

  def stub_each(answers) when is_list(answers) do
    Process.put(:ai_upstream_answers, answers)
    Process.put(:ai_upstream_requests, [])
    Process.put(:ai_upstream_read, 0)
    :ok
  end

  def requests, do: Enum.reverse(Process.get(:ai_upstream_requests, []))

  @impl true
  def post(url, headers, body, acc, fun) do
    request = %{url: url, headers: Map.new(headers), body: Jason.decode!(body)}
    Process.put(:ai_upstream_requests, [request | Process.get(:ai_upstream_requests, [])])

    case next_answer() do
      {:ok, status, content_type, parts} ->
        {:ok, deliver(status, content_type, parts, acc, fun)}

      {:cut, status, content_type, parts, reason} ->
        {:error, reason, deliver(status, content_type, parts, acc, fun)}

      {:held, status, content_type, parts} ->
        {:ok, status |> deliver(content_type, parts, acc, fun) |> hold(fun)}

      {:error, reason} ->
        {:error, reason, acc}

      nil ->
        {:error, :unstubbed, acc}
    end
  end

  defp hold(acc, fun) do
    stop = StabileoAi.InFlight.stop_message()

    receive do
      ^stop ->
        case fun.(:stop, acc) do
          {:halt, acc} -> acc
          acc -> hold(acc, fun)
        end

      {:part, part} ->
        case fun.({:data, part}, acc) do
          {:halt, acc} -> acc
          acc -> hold(acc, fun)
        end
    end
  end

  defp deliver(status, content_type, parts, acc, fun) do
    case fun.({:status, status, headers(content_type)}, acc) do
      {:halt, acc} -> acc
      acc -> Enum.reduce_while(parts, acc, &deliver_part(&1, &2, fun))
    end
  end

  defp headers(%{} = headers), do: Map.merge(%{"content-type" => "application/json"}, headers)
  defp headers(content_type), do: %{"content-type" => content_type}

  defp deliver_part(part, acc, fun) do
    Process.put(:ai_upstream_read, Process.get(:ai_upstream_read, 0) + 1)

    case fun.({:data, part}, acc) do
      {:halt, acc} -> {:halt, acc}
      acc -> {:cont, acc}
    end
  end

  defp next_answer do
    case Process.get(:ai_upstream_answers) do
      [last] ->
        last

      [next | rest] ->
        Process.put(:ai_upstream_answers, rest)
        next

      nil ->
        nil
    end
  end

  @doc "How many parts of the body the caller read before it stopped."
  def parts_read, do: Process.get(:ai_upstream_read, 0)
end
