defmodule StabileoAuth.Application do
  @moduledoc false

  use Application

  @impl true
  def start(_type, _args) do
    Supervisor.start_link(StabileoAuth.Geo.child_specs(),
      strategy: :one_for_one,
      name: StabileoAuth.Supervisor
    )
  end
end
