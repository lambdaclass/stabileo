defmodule StabileoRepo.Hold do
  @moduledoc """
  Whether this node may work on its database. Where `config :stabileo_repo, hold_until_verified:
  true` (production) it starts held, and only `StabileoPrivacy.Gate` opens it, once the erasure
  ledger shows that the database is not an older copy. While held there is no Oban, no maintenance
  and no HTTP beyond health and the reception of privacy requests.
  """

  @key {__MODULE__, :state}

  def required?, do: Application.get_env(:stabileo_repo, :hold_until_verified, false)

  def open?, do: state() == :open

  def state,
    do: :persistent_term.get(@key, if(required?(), do: {:held, :not_verified}, else: :open))

  def open!, do: :persistent_term.put(@key, :open)
  def hold!(reason), do: :persistent_term.put(@key, {:held, reason})

  @doc "Forgets the decision, for tests."
  def reset, do: :persistent_term.erase(@key)

  @doc "Runs `fun` once the node is open; a held node never gets there."
  def when_open(fun, every \\ 1_000) do
    if open?() do
      fun.()
    else
      receive(do: (:hold_never -> :ok), after: (every -> :ok))
      when_open(fun, every)
    end
  end
end
