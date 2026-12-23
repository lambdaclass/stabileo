defmodule StabileoPrivacy.Gate do
  @moduledoc """
  Run when the application starts, where `config :stabileo_privacy, gate: true` (production).
  The service does not start when the ledger shows that the database went back to before an
  erasure (`StabileoPrivacy.Release.reconcile_after_restore/0` has to run first), or when a line
  of the ledger was tampered with. A ledger that is missing, unreadable or that the service cannot
  write to is logged as an error and does not stop the service: the deploy keeps it in step
  (`docs/privacy/restore.md`).
  """

  require Logger

  alias StabileoPrivacy.Ledger

  @tampered [:ledger_without_genesis]

  def check! do
    case Ledger.check() do
      :ok ->
        :ok

      {:restore_needed, entries} ->
        raise "privacy gate: the database lacks #{length(entries)} erasure stage(s) the ledger records. " <>
                "Run StabileoPrivacy.Release.reconcile_after_restore() before starting the service."

      {:error, {:ledger_tampered, _line} = reason} ->
        refuse(reason)

      {:error, reason} when reason in @tampered ->
        refuse(reason)

      {:error, reason} ->
        Logger.error(
          "privacy gate: the erasure ledger is not in step (#{inspect(reason)}); see docs/privacy/restore.md"
        )

        :ok
    end
  end

  defp refuse(reason) do
    raise "privacy gate: the erasure ledger cannot be trusted (#{inspect(reason)}). " <>
            "See docs/privacy/restore.md before starting the service."
  end
end
