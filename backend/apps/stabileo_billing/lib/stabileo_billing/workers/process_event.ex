defmodule StabileoBilling.Workers.ProcessEvent do
  @moduledoc "Applies again a stored notification that could not be applied when it arrived."

  use Oban.Worker,
    queue: :billing,
    max_attempts: 1,
    unique: [keys: [:event_id], period: 60, states: [:available, :scheduled]]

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
