defmodule StabileoBilling.Workers.ProcessEvent do
  @moduledoc """
  Applies a stored notification: right after it was received, and again later while it cannot be
  applied yet. One job per event waits at a time; applying is idempotent (`Events.process/1`), so
  a job that runs twice changes nothing the second time. A job is stopped after `@timeout_ms`.
  """

  use Oban.Worker,
    queue: :billing,
    max_attempts: 1,
    unique: [keys: [:event_id], period: :infinity, states: [:available, :scheduled]]

  @timeout_ms 60_000

  @impl Oban.Worker
  def timeout(_job), do: @timeout_ms

  def enqueue_now(event_id), do: %{"event_id" => event_id} |> new() |> Oban.insert()

  alias StabileoBilling.Events

  def enqueue(event_id, attempt) do
    delay = min(Integer.pow(2, attempt) * 5, 3_600)
    %{"event_id" => event_id} |> new(schedule_in: delay) |> Oban.insert()
  end

  @impl Oban.Worker
  def perform(%Oban.Job{args: %{"event_id" => id}}) do
    _ = Events.process(id)
    :ok
  end
end
