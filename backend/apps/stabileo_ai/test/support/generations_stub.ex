defmodule StabileoAi.GenerationsStub do
  @moduledoc """
  `StabileoAi.Generations.Http` for tests: `stub/1` takes the list of answers OpenRouter gives,
  one per call, for the calling process; the last one repeats. `calls/0` reads back the URLs asked.
  """

  @behaviour StabileoAi.Generations.Http

  def stub(answers) when is_list(answers) do
    Process.put(:generation_answers, answers)
    Process.put(:generation_calls, [])
    :ok
  end

  def calls, do: Enum.reverse(Process.get(:generation_calls, []))

  @doc "OpenRouter's report of a generation."
  def report(id, cost, overrides \\ %{}) do
    {:ok, 200,
     %{
       "data" =>
         Map.merge(
           %{
             "id" => id,
             "total_cost" => cost,
             "tokens_prompt" => 1_000,
             "tokens_completion" => 120,
             "native_tokens_cached" => 0,
             "cancelled" => true
           },
           overrides
         )
     }}
  end

  @impl true
  def get(url, headers) do
    Process.put(:generation_calls, [{url, Map.new(headers)} | Process.get(:generation_calls, [])])

    case Process.get(:generation_answers, []) do
      [] ->
        {:error, :unstubbed}

      [last] ->
        last

      [next | rest] ->
        Process.put(:generation_answers, rest)
        next
    end
  end
end
