defmodule StabileoAi.Workers.LimitNotice do
  @moduledoc "Tells the team what became of a change of OpenRouter's limit."

  use Oban.Worker, queue: :ai_monitor, max_attempts: 5

  alias StabileoAi.Limits.Raise
  alias StabileoAi.Monitor.{Channel, Messages, Settings}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.AiLimitChange

  def for(%AiLimitChange{id: id}), do: new(%{"change" => id})

  @impl Oban.Worker
  def backoff(%Oban.Job{attempt: attempt}), do: 15 * Integer.pow(2, attempt - 1)

  @impl Oban.Worker
  def perform(%Oban.Job{args: %{"change" => id}}) do
    change = Repo.get!(AiLimitChange, id)
    raised = Raise.raised(change.period_on)
    message = Messages.limit_change(change, raised, Settings.current()["language"])

    case Channel.send(:main, message) do
      {:error, :not_configured} -> :ok
      sent -> sent
    end
  end
end
