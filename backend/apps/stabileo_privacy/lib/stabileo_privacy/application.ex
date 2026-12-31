defmodule StabileoPrivacy.Application do
  @moduledoc false

  use Application

  alias StabileoPrivacy.{Gate, Keeper, Ledger, Retention}
  alias StabileoRepo.Hold

  @impl true
  def start(_type, _args) do
    if Hold.required?(), do: verify()

    children =
      if(Ledger.configured?() and Hold.required?(), do: [Keeper], else: []) ++
        if(Hold.open?() and Retention.enabled?(), do: [Retention], else: [])

    Supervisor.start_link(children, strategy: :one_for_one, name: StabileoPrivacy.Supervisor)
  end

  defp verify do
    if Oban.whereis(Oban), do: raise("privacy gate: Oban started before the ledger was checked")
    if Gate.run() == :open, do: {:ok, _} = StabileoMarketing.Application.start_jobs()
  end
end
