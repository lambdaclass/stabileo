defmodule StabileoMarketing.Application do
  @moduledoc false

  use Application

  alias StabileoRepo.Hold

  @impl true
  def start(_type, _args) do
    children = if Hold.open?(), do: [jobs()], else: []
    Supervisor.start_link(children, strategy: :one_for_one, name: StabileoMarketing.Supervisor)
  end

  @doc "Starts Oban on a node that was held. Only `StabileoPrivacy` calls it."
  def start_jobs, do: Supervisor.start_child(StabileoMarketing.Supervisor, jobs())

  @doc "Stops Oban on a node that has to be held."
  def stop_jobs do
    with :ok <- Supervisor.terminate_child(StabileoMarketing.Supervisor, Oban),
         do: Supervisor.delete_child(StabileoMarketing.Supervisor, Oban)
  end

  defp jobs, do: {Oban, Application.fetch_env!(:stabileo_marketing, Oban)}
end
