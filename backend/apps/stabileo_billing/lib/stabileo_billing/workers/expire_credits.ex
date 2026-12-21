defmodule StabileoBilling.Workers.ExpireCredits do
  @moduledoc "Empties the credit lots whose time ran out, account by account, under each account's lock."

  use Oban.Worker, queue: :billing, max_attempts: 1

  require Logger

  alias StabileoAi.Ledger

  @impl Oban.Worker
  def perform(_job) do
    Enum.each(Ledger.due_accounts(), fn {account_id, mode} ->
      case Ledger.expire_account(account_id, mode) do
        {:ok, _balance} ->
          :ok

        {:error, reason} ->
          Logger.warning(
            "credits of #{account_id} (#{mode}) not expired: #{StabileoBilling.Redact.reason(reason)}"
          )
      end
    end)
  end
end
