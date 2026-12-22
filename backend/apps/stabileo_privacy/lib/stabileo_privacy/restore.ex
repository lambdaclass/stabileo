defmodule StabileoPrivacy.Restore do
  @moduledoc """
  After a backup is restored, and before anything else runs against it: replays from the ledger
  every erasure the restored database no longer reflects, with the same steps as the first time
  (audit, conversion jobs, comments, review decisions, and the account deleted or pseudonymized),
  then checks the ledger and the database agree. Run it through `StabileoPrivacy.Release`, with
  the endpoint and Oban stopped, so no worker sends a restored job and nobody signs in meanwhile.
  """

  import Ecto.Query

  alias StabileoPrivacy.{Erasure, Impact, Ledger, Tasks}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{Account, PrivacyRequest}

  def reconcile do
    with {:ok, entries} <- Ledger.read() do
      replayed = entries |> Ledger.latest() |> Enum.map(&replay/1)

      case Ledger.check() do
        :ok ->
          {:ok, %{replayed: Enum.count(replayed, &(&1 == :replayed)), entries: length(replayed)}}

        other ->
          {:error, {:not_reconciled, other}}
      end
    end
  end

  defp replay(entry) do
    {:ok, outcome} =
      Repo.transaction(fn ->
        request = request_for(entry)
        account = account_for(entry)
        if account, do: replay_account(request, account, entry), else: :recorded
      end)

    outcome
  end

  defp replay_account(request, account, entry) do
    impact = Impact.compute(account)
    jobs = Erasure.replay(request, account, entry)
    Tasks.create_for(request, %{impact | reviews: []}, jobs)
    undecided = (entry["reviews"] || []) -- Map.keys(entry["decisions"] || %{})
    if entry["stage"] == "separable", do: Tasks.create_reviews(request, undecided)
    :replayed
  end

  defp request_for(entry) do
    status = if entry["stage"] == "final", do: "executed", else: "needs_review"

    results = %{
      "restored_from_ledger" => true,
      "profile" => %{"count" => 1, "action" => entry["outcome"]},
      "review" =>
        Map.new(entry["decisions"] || %{}, fn {code, decision} ->
          {code, %{"decision" => decision, "basis" => "restored_from_ledger"}}
        end)
    }

    case Repo.one(
           from(r in PrivacyRequest,
             where: r.reference == ^entry["reference"],
             lock: "FOR UPDATE"
           )
         ) do
      nil ->
        Repo.insert!(%PrivacyRequest{
          reference: entry["reference"],
          kind: "erasure",
          channel: "admin",
          status: status,
          received_at: time(entry["received_at"]),
          executed_at: time(entry["at"]),
          account_hash: entry["account_hash"],
          review_reasons: entry["reviews"] || [],
          results: results
        })

      %PrivacyRequest{status: current} = request when current in ~w(executed closed) ->
        request

      request ->
        request
        |> Ecto.Changeset.change(
          status: status,
          executed_at: request.executed_at || time(entry["at"]),
          account_hash: entry["account_hash"],
          review_reasons: Enum.uniq(request.review_reasons ++ (entry["reviews"] || [])),
          results: Map.merge(request.results, results)
        )
        |> Repo.update!()
    end
  end

  defp account_for(%{"account_hash" => hash, "outcome" => outcome, "reference" => reference}) do
    pseudonym = "erased-#{String.downcase(reference)}@erased.invalid"

    Repo.one(
      from(a in Account,
        where: fragment("encode(sha256(convert_to(?::text, 'UTF8')), 'hex')", a.id) == ^hash
      )
    )
    |> case do
      %Account{email: ^pseudonym} when outcome == "pseudonymized" -> nil
      other -> other
    end
  end

  defp time(nil), do: DateTime.utc_now() |> DateTime.truncate(:second)

  defp time(iso) do
    {:ok, t, _} = DateTime.from_iso8601(iso)
    DateTime.truncate(t, :second)
  end
end
