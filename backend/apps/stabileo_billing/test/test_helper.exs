live = if StabileoBilling.live_allowed?(), do: [], else: [:live_build]
ExUnit.start(exclude: [:exhaustive] ++ live)
Ecto.Adapters.SQL.Sandbox.mode(StabileoRepo.Repo, :manual)
