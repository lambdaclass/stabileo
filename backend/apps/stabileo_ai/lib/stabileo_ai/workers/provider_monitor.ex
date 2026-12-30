defmodule StabileoAi.Workers.ProviderMonitor do
  @moduledoc "Looks at OpenRouter's account: every minute if it is due, and at once when a request was refused over it."

  use Oban.Worker, queue: :ai_monitor, max_attempts: 1

  @impl Oban.Worker
  def perform(%Oban.Job{args: %{"now" => true}}), do: StabileoAi.Monitor.refresh()
  def perform(_job), do: StabileoAi.Monitor.tick()
end
