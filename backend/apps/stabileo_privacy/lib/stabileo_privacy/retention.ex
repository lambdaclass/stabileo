defmodule StabileoPrivacy.Retention do
  @moduledoc """
  Once a day, on an open node: forgets identifiers of closed requests, settles conversion jobs that
  were in flight, compares the whole register with the database, expires `erased_accounts`, and
  removes pseudonymized accounts nothing points to anymore.
  """

  use GenServer

  require Logger

  import Ecto.Query

  alias StabileoPrivacy.{Gate, Ledger, Register, Requests, Tasks}
  alias StabileoRepo.{Features, Hold, Repo}
  alias StabileoRepo.Schemas.{Account, AiPayment, Assignment, AssignmentAttempt, ErasedAccount}

  @every :timer.hours(24)
  @first :timer.minutes(7)

  def enabled?, do: Application.get_env(:stabileo_privacy, :retention, true)

  @doc "Starts it on a node that was held at boot and has just opened."
  def start_under(supervisor),
    do: if(enabled?(), do: Supervisor.start_child(supervisor, __MODULE__), else: :ok)

  def start_link(_opts), do: GenServer.start_link(__MODULE__, nil, name: __MODULE__)

  @impl true
  def init(nil) do
    Process.send_after(self(), :run, @first)
    {:ok, nil}
  end

  @impl true
  def handle_info(:run, state) do
    if Hold.open?(), do: run()
    Process.send_after(self(), :run, @every)
    {:noreply, state}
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
    case Ledger.configured?() && Register.compare() do
      false ->
        :unconfigured

      :ok ->
        Register.note(nil)

      problem ->
        name = Gate.name(problem)
        Logger.critical("privacy register does not match the database: #{inspect(problem)}")
        Register.note(name)
        with({:error, reason} <- problem, true <- Gate.went_back?(reason), do: Gate.close(reason))
        name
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
