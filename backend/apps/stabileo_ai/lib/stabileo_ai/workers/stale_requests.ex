defmodule StabileoAi.Workers.StaleRequests do
  @moduledoc "Closes the requests a stopped server left started and has their cost asked of OpenRouter."

  use Oban.Worker, queue: :ai_costs, max_attempts: 1

  @impl Oban.Worker
  def perform(_job) do
    {:ok, _closed} = StabileoAi.Requests.close_all_stale()
    :ok
  end
end
