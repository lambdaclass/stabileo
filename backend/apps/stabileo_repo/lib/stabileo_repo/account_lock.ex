defmodule StabileoRepo.AccountLock do
  @moduledoc """
  The first lock of every transaction that writes data owned by an account. Writers take the
  account row `FOR SHARE`, and an erasure or a restriction takes it `FOR UPDATE`, always before
  any advisory or row lock of its own, so the two can wait for each other but never in a cycle.
  Inside the transaction the answer is current: a restricted or deleted account writes nothing.

  Tests can set `config :stabileo_repo, :account_lock_hook, fun` to pause right after the lock.
  """

  import Ecto.Query

  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.Account

  @doc "Must run inside a transaction. `:ok` while the account exists, is active and is not restricted."
  def share(account_id) do
    row =
      Repo.one(
        from(a in Account,
          where: a.id == ^account_id,
          lock: "FOR SHARE",
          select: {a.is_active, a.restricted_at}
        )
      )

    hook(:shared, account_id)

    case row do
      {true, nil} -> :ok
      _ -> {:error, :account_unavailable}
    end
  end

  @doc "`share/1` that rolls the transaction back when the account cannot write."
  def share!(account_id) do
    with {:error, reason} <- share(account_id), do: Repo.rollback(reason)
  end

  @doc "Must run inside a transaction. The account row locked `FOR UPDATE`, or nil."
  def exclusive(account_id) do
    account = Repo.one(from(a in Account, where: a.id == ^account_id, lock: "FOR UPDATE"))
    hook(:exclusive, account_id)
    account
  end

  defp hook(stage, account_id) do
    case Application.get_env(:stabileo_repo, :account_lock_hook) do
      fun when is_function(fun, 2) -> fun.(stage, account_id)
      _ -> :ok
    end
  end
end
