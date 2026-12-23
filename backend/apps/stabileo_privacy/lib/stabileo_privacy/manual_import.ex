defmodule StabileoPrivacy.ManualImport do
  @moduledoc """
  Turns the evidence `scripts/privacy/manual-erasure.sql` commits together with the erasure into a
  request with its original reception and deadlines, its tasks and its ledger entry, by the
  same protocol as an erasure: all of it, or nothing and the next call starts over.
  """

  import Ecto.Query

  alias StabileoPrivacy.{Deadlines, Ledger, Tasks}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{AdminAction, PrivacyRequest}

  @action "privacy.manual_erasure"

  def run(reference, account_hash) do
    with :ok <- valid(account_hash, ~r/\A[0-9a-f]{64}\z/, :invalid_hash),
         :ok <- valid(reference, ~r/\A[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}\z/, :invalid_reference),
         {:ok, request} <- Repo.transaction(fn -> import_locked(reference, account_hash) end),
         :ok <- Ledger.confirm(request),
         do: {:ok, request}
  end

  @doc "References of erasures made by hand whose evidence is here and that nobody imported yet."
  def pending do
    known = from(r in PrivacyRequest, select: r.reference)

    Repo.all(
      from(a in AdminAction,
        where: a.action == @action,
        where: fragment("?->>'reference'", a.details) not in subquery(known),
        select: fragment("?->>'reference'", a.details)
      )
    )
  end

  defp valid(value, format, error),
    do: if(is_binary(value) and value =~ format, do: :ok, else: {:error, error})

  defp import_locked(reference, account_hash) do
    Repo.query!("SELECT pg_advisory_xact_lock(hashtext($1))", ["privacy-manual-import"])

    with {:ok, evidence} <- evidence(reference, account_hash),
         :ok <- gone(account_hash),
         {:ok, received_at, erased_at} <- dates(evidence),
         {:ok, request} <- request(reference, account_hash, received_at, erased_at) do
      if Ledger.coverage(request) == "missing",
        do: with_intent(request, evidence),
        else: request
    else
      {:error, reason} -> Repo.rollback(reason)
    end
  end

  defp with_intent(request, evidence) do
    Tasks.create_for_manual(request, evidence["conversions"] || [])

    case Ledger.intend(request) do
      {:ok, request} -> request
      {:error, reason} -> Repo.rollback(reason)
    end
  end

  defp evidence(reference, account_hash) do
    from(a in AdminAction,
      where: a.action == @action,
      where:
        fragment("?->>'reference'", a.details) == ^reference or
          fragment("?->>'account_hash'", a.details) == ^account_hash,
      select: a.details
    )
    |> Repo.all()
    |> case do
      [] -> {:error, :not_committed}
      [%{"reference" => ^reference, "account_hash" => ^account_hash} = details] -> {:ok, details}
      _contradictory -> {:error, :evidence_conflict}
    end
  end

  defp gone(account_hash),
    do: if(Ledger.live_account?(account_hash), do: {:error, :account_exists}, else: :ok)

  defp dates(evidence) do
    with {:ok, received_at, _} <- parse(evidence["received_at"]),
         {:ok, erased_at, _} <- parse(evidence["erased_at"]),
         true <- DateTime.compare(received_at, erased_at) != :gt,
         true <- DateTime.compare(erased_at, DateTime.utc_now()) != :gt do
      {:ok, DateTime.truncate(received_at, :second), DateTime.truncate(erased_at, :second)}
    else
      _ -> {:error, :invalid_dates}
    end
  end

  defp parse(value) when is_binary(value), do: DateTime.from_iso8601(value)
  defp parse(_value), do: :error

  defp request(reference, account_hash, received_at, erased_at) do
    case Repo.one(from(r in PrivacyRequest, where: r.reference == ^reference, lock: "FOR UPDATE")) do
      nil ->
        {:ok,
         Repo.insert!(%PrivacyRequest{
           reference: reference,
           kind: "erasure",
           channel: "email",
           status: "executed",
           received_at: received_at,
           due_at: Deadlines.default_due("erasure", received_at),
           executed_at: erased_at,
           account_hash: account_hash,
           results: %{"profile" => %{"count" => 1, "action" => "deleted"}, "manual" => true}
         })}

      %PrivacyRequest{account_hash: ^account_hash, results: %{"manual" => true}} = request ->
        {:ok, request}

      _other ->
        {:error, :reference_conflict}
    end
  end
end
