defmodule StabileoPrivacy.Gate do
  @moduledoc """
  Decides at boot whether the node opens (`StabileoRepo.Hold`): only when the erasure ledger is
  present, intact, current, writable by this very process and in agreement with the database, and
  no node was away from it so long that the whole machine could be an old copy.
  Anything else holds it, with the reason in the log; what to do for each is in `docs/privacy/restore.md`.
  """

  require Logger

  alias StabileoPrivacy.{Ledger, ManualImport}
  alias StabileoRepo.Hold

  def run do
    case verdict() do
      :ok ->
        Logger.notice("privacy gate: open, #{Ledger.head_line()}")
        warn_manual(ManualImport.pending())
        Hold.open!()
        :open

      problem ->
        reason = name(problem)
        Logger.critical("privacy gate: HELD, #{reason}: #{describe(problem)}")
        Hold.hold!(reason)
        {:held, reason}
    end
  end

  defp warn_manual([]), do: :ok

  defp warn_manual(references) do
    Logger.warning(
      "privacy gate: erasures made by hand and not imported: #{Enum.join(references, ", ")}; " <>
        "a restored copy would not remember them. Run StabileoPrivacy.Release.import_manual_erasure/2"
    )
  end

  # The comparison with the database first: it names what is wrong more precisely.
  defp verdict, do: with(:ok <- Ledger.check(), do: Ledger.recent())

  defp name({:restore_needed, _}), do: :restore_needed
  defp name({:error, reason}) when is_atom(reason), do: reason
  defp name({:error, reason}) when is_tuple(reason), do: elem(reason, 0)

  defp describe({:restore_needed, states}),
    do:
      "the database lacks #{length(states)} step(s) the ledger records. Stop the service and run " <>
        "StabileoPrivacy.Release.reconcile_after_restore()"

  defp describe({:error, reason}), do: "#{inspect(reason)}; see docs/privacy/restore.md"
end
