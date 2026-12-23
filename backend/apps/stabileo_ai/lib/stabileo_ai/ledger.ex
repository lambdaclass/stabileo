defmodule StabileoAi.Ledger do
  @moduledoc """
  An account's AI balance and the append-only entries that explain it.

  Every change locks the account's `ai_balances` row, writes one entry carrying
  the balance it leaves, and updates the row, in one transaction.
  """

  import Ecto.Query

  alias StabileoAuth.AdminAudit
  alias StabileoRepo.{AccountLock, Features, Listing, Repo}
  alias StabileoRepo.Schemas.{Account, AiBalance, AiLedgerEntry}

  def balance(account_id) do
    Repo.one(from(b in AiBalance, where: b.account_id == ^account_id, select: b.balance_micros)) ||
      0
  end

  def list(account_id, params) do
    from(e in AiLedgerEntry, where: e.account_id == ^account_id)
    |> Listing.paginate(params, [:inserted_at], :inserted_at, default_dir: :desc)
  end

  @doc """
  Call inside a transaction. Creates the row at zero when the account has none. Locks the account
  first, as an erasure does; whoever gives balance checks `AccountLock.share!/1` before.
  """
  def lock(account_id) do
    AccountLock.share(account_id)

    Repo.insert_all(
      AiBalance,
      [%{account_id: account_id, balance_micros: 0, inserted_at: now(), updated_at: now()}],
      on_conflict: :nothing,
      conflict_target: :account_id
    )

    Repo.one!(from(b in AiBalance, where: b.account_id == ^account_id, lock: "FOR UPDATE"))
  end

  @doc "Call inside a transaction, with the row from `lock/1`."
  def post(%AiBalance{} = balance, kind, amount_micros, attrs \\ %{}) do
    after_micros = balance.balance_micros + amount_micros

    entry =
      attrs
      |> Map.merge(%{
        account_id: balance.account_id,
        kind: kind,
        amount_micros: amount_micros,
        balance_after_micros: after_micros
      })
      |> then(&AiLedgerEntry.changeset(%AiLedgerEntry{}, &1))

    with {:ok, entry} <- Repo.insert(entry),
         {:ok, balance} <-
           balance |> Ecto.Changeset.change(balance_micros: after_micros) |> Repo.update() do
      {:ok, entry, balance}
    end
  end

  @doc """
  The balance an account sees. An account that never had the starting balance gets it here, so
  it shows before the first request and not only after one.
  """
  def opening_balance(account_id) do
    with true <- Features.ai_signup_grant_micros() > 0 and not granted?(account_id),
         {:ok, %AiBalance{} = balance} <-
           Repo.transaction(fn -> grant_or_rollback(account_id) end) do
      balance.balance_micros
    else
      _ -> balance(account_id)
    end
  end

  defp grant_or_rollback(account_id) do
    AccountLock.share!(account_id)

    case account_id |> lock() |> signup_grant() do
      {:ok, balance} -> balance
      {:error, reason} -> Repo.rollback(reason)
    end
  end

  @doc "The starting balance, once per account. Answers the row as it stands afterwards."
  def signup_grant(%AiBalance{} = balance) do
    amount = Features.ai_signup_grant_micros()

    if amount > 0 and not granted?(balance.account_id) do
      with {:ok, _entry, balance} <- post(balance, "signup_grant", amount), do: {:ok, balance}
    else
      {:ok, balance}
    end
  end

  defp granted?(account_id) do
    Repo.exists?(
      from(e in AiLedgerEntry, where: e.account_id == ^account_id and e.kind == "signup_grant")
    )
  end

  def admin_grant(%Account{} = admin, account_id, params) do
    with {:ok, account} <- fetch_account(account_id),
         {:ok, amount, note} <- grant_params(params) do
      AdminAudit.run(admin, "ai.grant", fn -> grant(admin, account, amount, note) end)
    end
  end

  defp grant(admin, account, amount, note) do
    AccountLock.share!(account.id)
    grant_locked(admin, account, amount, note)
  end

  defp grant_locked(admin, account, {:target, target}, note) do
    balance = lock(account.id)

    case target - balance.balance_micros do
      0 -> {:error, {:validation, %{"target_micros" => ["is the balance already"]}}}
      amount -> grant_on(admin, account, balance, amount, note, %{target_micros: target})
    end
  end

  defp grant_locked(admin, account, amount, note),
    do: grant_on(admin, account, lock(account.id), amount, note, %{})

  defp grant_on(admin, account, balance, amount, note, extra) do
    attrs = %{admin_id: admin.id, note: note}

    with {:ok, entry, _balance} <- post(balance, "admin_grant", amount, attrs) do
      {:ok, entry, {"account", account.id},
       Map.merge(%{amount_micros: amount, note: note}, extra)}
    end
  end

  def fetch_account(id) do
    with {:ok, uuid} <- Ecto.UUID.cast(id),
         %Account{} = account <- Repo.get(Account, uuid) do
      {:ok, account}
    else
      _ -> {:error, :not_found}
    end
  end

  defp grant_params(%{"target_micros" => target} = params) do
    note = params["note"]

    errors =
      %{}
      |> put_unless(
        is_integer(target) and target >= 0,
        "target_micros",
        "must be a whole number, zero or more"
      )
      |> put_unless(is_binary(note) and String.trim(note) != "", "note", "can't be blank")

    if errors == %{},
      do: {:ok, {:target, target}, String.trim(note)},
      else: {:error, {:validation, errors}}
  end

  defp grant_params(params) do
    amount = params["amount_micros"]
    note = params["note"]

    errors =
      %{}
      |> put_unless(
        is_integer(amount) and amount != 0,
        "amount_micros",
        "must be a whole number other than zero"
      )
      |> put_unless(is_binary(note) and String.trim(note) != "", "note", "can't be blank")

    if errors == %{}, do: {:ok, amount, String.trim(note)}, else: {:error, {:validation, errors}}
  end

  defp put_unless(errors, true, _key, _message), do: errors
  defp put_unless(errors, _ok, key, message), do: Map.put(errors, key, [message])

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)
end
