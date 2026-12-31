defmodule StabileoAi.Workers.ProviderMonitor do
  @moduledoc "Looks at OpenRouter's account: every minute if it is due, and at once when a request was refused over it or had its limit raised."

  use Oban.Worker, queue: :ai_monitor, max_attempts: 1

  @impl Oban.Worker
  def perform(%Oban.Job{args: %{"now" => true}}), do: StabileoAi.Monitor.refresh()
  def perform(%Oban.Job{args: %{"raised" => true}}), do: StabileoAi.Monitor.reread()
  def perform(_job), do: StabileoAi.Monitor.tick()
end
