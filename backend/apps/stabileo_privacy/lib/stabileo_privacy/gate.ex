defmodule StabileoPrivacy.Gate do
  @moduledoc """
  Decides whether the node opens (`StabileoRepo.Hold`): only when the register kept outside the
  machine and the database agree, and the database is the latest state of itself.

  Without an answer from the register it opens only on an ordinary restart
  (`StabileoPrivacy.Continuity`). Everything else holds it, with the reason in the log; what to do
  for each is in `docs/privacy/restore.md`. `StabileoPrivacy.Keeper` asks again every minute.
  """

  require Logger

  alias StabileoPrivacy.{Continuity, Ledger, ManualImport, Register}
  alias StabileoRepo.{Hold, Repo}

  # The database is, or may be, older than something that already happened.
  @never_tolerated ~w(restored_copy register_conflict ledger_tampered)a

  def run do
    case verdict() do
      :ok ->
        Register.note(nil)
        open()

      {:first_use, line} ->
        {:ok, :ok} = Repo.transaction(fn -> Ledger.import!([{0, line}], now()) end)
        open()

      {:tolerated, problem} ->
        Logger.critical(
          "privacy gate: open without the register, #{describe(problem)}. This is an ordinary " <>
            "restart of a node that was open, so it is not a restored copy"
        )

        Register.note(name(problem))
        open()

      problem ->
        hold(problem)
    end
  end

  defp hold(problem) do
    reason = name(problem)
    Logger.critical("privacy gate: HELD, #{reason}: #{describe(problem)}")
    Hold.hold!(reason)
    {:held, reason}
  end

  @doc "Closes a node that was open when `reason` shows that its database went back."
  def close(reason) do
    Logger.critical("privacy gate: CLOSED while running, #{describe({:error, reason})}")
    Hold.hold!(name({:error, reason}))
    StabileoMarketing.Application.stop_jobs()
  end

  @doc "Whether an error of the register means that this database went back."
  def went_back?(reason), do: name({:error, reason}) in ~w(restored_copy register_conflict)a

  defp open do
    case Continuity.save() do
      :ok ->
        Logger.notice("privacy gate: open, #{Ledger.head_line()}")
        warn_manual(ManualImport.pending())
        Hold.open!()
        :open

      problem ->
        hold(problem)
    end
  end

  defp warn_manual([]), do: :ok

  defp warn_manual(references) do
    Logger.warning(
      "privacy gate: erasures made by hand and not imported: #{Enum.join(references, ", ")}; " <>
        "a restored copy would not remember them. Run StabileoPrivacy.Release.import_manual_erasure/2"
    )
  end

  defp verdict do
    with {:error, reason} = problem <- Register.compare() do
      if name({:error, reason}) not in @never_tolerated and Continuity.ordinary_restart?(),
        do: {:tolerated, problem},
        else: problem
    end
  end

  @doc "The reason of a verdict, without its details."
  def name({:restore_needed, _}), do: :restore_needed
  def name({:error, reason}) when is_atom(reason), do: reason
  def name({:error, reason}) when is_tuple(reason), do: elem(reason, 0)

  defp describe({:restore_needed, lines}),
    do:
      "the database lacks #{length(lines)} line(s) of the register, or does not show what they " <>
        "say. Run StabileoPrivacy.Release.reconcile_after_restore()"

  defp describe({:error, :restored_copy}),
    do:
      "a later state of this database wrote to the register. Reconcile and reopen as in docs/privacy/restore.md"

  defp describe({:error, reason}), do: "#{inspect(reason)}; see docs/privacy/restore.md"

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)
end
