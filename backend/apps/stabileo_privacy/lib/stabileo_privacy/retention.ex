defmodule StabileoPrivacy.Retention do
  @moduledoc """
  Once a day, on an open node: forgets identifiers of closed requests, settles conversion jobs that
  were in flight, checks the ledger and finishes what it missed, expires `erased_accounts`, and removes pseudonymized
  accounts nothing points to anymore. Every few minutes, notes in the ledger's witness that the
  node is alive.
  """

  use GenServer

  require Logger

  import Ecto.Query

  alias StabileoPrivacy.{Ledger, Requests, Tasks}
  alias StabileoRepo.{Features, Repo}
  alias StabileoRepo.Schemas.{Account, AiPayment, Assignment, AssignmentAttempt, ErasedAccount}

  @every :timer.hours(24)
  @first :timer.minutes(7)
  @beat :timer.minutes(5)

  def start_link(_opts), do: GenServer.start_link(__MODULE__, nil, name: __MODULE__)

  @impl true
  def init(nil) do
    Process.send_after(self(), :run, @first)
    Process.send_after(self(), :beat, @beat)
    {:ok, nil}
  end

  @impl true
  def handle_info(:run, state) do
    run()
    Process.send_after(self(), :run, @every)
    {:noreply, state}
  end

  def handle_info(:beat, state) do
    beat()
    Process.send_after(self(), :beat, @beat)
    {:noreply, state}
  end

  def beat do
    with true <- Ledger.configured?(), {:error, reason} <- Ledger.beat() do
      Logger.error("privacy ledger: the node could not note it is alive: #{inspect(reason)}")
      {:error, reason}
    else
      _ -> :ok
    end
  rescue
    error -> Logger.error("privacy ledger: beat failed: #{Exception.message(error)}")
  end

  def run(now \\ DateTime.utc_now()) do
    purged = Requests.purge_identifiers(Features.privacy_identifier_retention_days())
    settled = Tasks.settle_in_flight()
    ledger = ledger()
    {expired, _} = Repo.delete_all(from(e in ErasedAccount, where: e.expires_at < ^now))
    tombstones = remove_empty_pseudonymized()

    Logger.info(
      "privacy retention: #{purged} requests purged, #{settled} in-flight sends settled, ledger #{inspect(ledger)}, #{expired} erasure records expired, #{tombstones} pseudonymized accounts removed"
    )

    %{purged: purged, settled: settled, ledger: ledger, expired: expired, tombstones: tombstones}
  rescue
    error ->
      Logger.error("privacy retention failed: #{Exception.message(error)}")
      %{purged: 0, settled: 0, ledger: :failed, expired: 0, tombstones: 0}
  end

  defp ledger do
    case Ledger.configured?() && Ledger.check() do
      false ->
        :unconfigured

      :ok ->
        :ok

      other ->
        Logger.error("privacy ledger does not match the database: #{inspect(other)}")
        other
    end
  end

  defp remove_empty_pseudonymized do
    {count, _} =
      Repo.delete_all(
        from(a in Account,
          where: like(a.email, "erased-%@erased.invalid") and not a.is_active,
          where: a.id not in subquery(from(s in Assignment, select: s.account_id)),
          where: a.id not in subquery(from(t in AssignmentAttempt, select: t.account_id)),
          where: a.id not in subquery(from(p in AiPayment, select: p.account_id))
        )
      )

    count
  end
end
