defmodule StabileoPrivacy.Gate do
  @moduledoc """
  Run when the application starts, where `config :stabileo_privacy, gate: true` (production).
  The service does not start while the erasure ledger is missing, unreadable or ahead of the
  database: a backup was restored and `StabileoPrivacy.Release.reconcile_after_restore/0` has to
  run first.
  """

  alias StabileoPrivacy.Ledger

  def check! do
    case Ledger.check() do
      :ok ->
        :ok

      {:restore_needed, entries} ->
        raise "privacy gate: the database lacks #{length(entries)} erasure stage(s) the ledger records. " <>
                "Run StabileoPrivacy.Release.reconcile_after_restore() before starting the service."

      {:error, reason} ->
        raise "privacy gate: the erasure ledger cannot be trusted (#{inspect(reason)}). " <>
                "See docs/privacy/restore.md before starting the service."
    end
  end
end
