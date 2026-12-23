defmodule StabileoAuth.Application do
  @moduledoc false

  use Application

  @impl true
  def start(_type, _args) do
    Supervisor.start_link(
      StabileoAuth.Geo.child_specs() ++
        [
          StabileoAuth.Community,
          StabileoAuth.Autoresearch.Workers,
          StabileoAuth.Autoresearch.PublicSummary
        ] ++ institution_sync(),
      strategy: :one_for_one,
      name: StabileoAuth.Supervisor
    )
  end

  defp sync_institutions,
    do: StabileoRepo.Hold.when_open(&StabileoAuth.Institutions.sync_auto/0)

  defp institution_sync do
    if Application.get_env(:stabileo_auth, :sync_institutions_on_boot, true),
      do: [
        Supervisor.child_spec({Task, &sync_institutions/0}, restart: :temporary)
      ],
      else: []
  end
end
