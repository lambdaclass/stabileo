defmodule StabileoAi.Application do
  @moduledoc false

  use Application

  @impl true
  def start(_type, _args) do
    StabileoAi.ConfidentialLogs.install()

    Supervisor.start_link([StabileoAi.InFlight],
      strategy: :one_for_one,
      name: StabileoAi.Supervisor
    )
  end
end
