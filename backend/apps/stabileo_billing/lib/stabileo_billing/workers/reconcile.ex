defmodule StabileoBilling.Workers.Reconcile do
  @moduledoc "Runs `StabileoBilling.Reconcile` on a schedule; persisted in Oban, so a restart loses nothing."

  use Oban.Worker, queue: :billing, max_attempts: 1, unique: [period: 300]

  @impl Oban.Worker
  def perform(_job) do
    {:ok, _report} = StabileoBilling.Reconcile.run()
    :ok
  end
end
