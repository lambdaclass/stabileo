defmodule StabileoPrivacy.Restore do
  @moduledoc """
  After a backup is restored, and before anything else runs against it: takes every request the
  ledger remembers to where it had got, with its dates, decisions and tasks, by the same steps as
  the first time. An intent nobody confirmed erases nothing: its account comes back restricted and
  its request waits for a person; it is answered in `uncertain`, also when nothing had to be
  replayed, until a later step of that request is confirmed. Run it through `StabileoPrivacy.Release`, with the service
  stopped, as many times as needed.
  """

  import Ecto.Query

  alias StabileoPrivacy.{Erasure, Impact, Ledger, Requests, Tasks}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{Account, PrivacyRequest}

  def reconcile do
    case Ledger.check() do
      :ok ->
        with({:ok, entries} <- Ledger.read(), do: summary(0, entries))

      {:restore_needed, states} ->
        Enum.each(states, &replay_all/1)
        verify(states)

      error ->
        error
    end
  end

  defp replay_all(state), do: {:ok, _} = Repo.transaction(fn -> replay(state) end)

  defp verify(states) do
    with :ok <- Ledger.check(), {:ok, entries} <- Ledger.read() do
      summary(length(states), entries)
    else
      other -> {:error, {:not_reconciled, other}}
    end
  end

  defp summary(replayed, entries) do
    states = Ledger.latest(entries)
    uncertain = for %{"uncertain" => true, "reference" => r} <- states, do: r
    {:ok, %{replayed: replayed, uncertain: uncertain, entries: length(states)}}
  end

  defp replay(state) do
    account = account_for(state)
    {request, new?} = request_for(state, account)
    impact = if account, do: Impact.compute(account), else: Impact.none()
    jobs = Erasure.replay(request, account, state)

    if state["stage"] != "restricted" do
      if account, do: Tasks.create_for(request, %{impact | reviews: []}, jobs)
      if account == nil and new?, do: Tasks.create_without_account(request)
      Tasks.follow_sends(request, jobs.in_flight)
      Tasks.record_outcomes(request, jobs.outcomes)
      Tasks.create_reviews(request, request.review_reasons)

      for {code, d} <- state["decisions"], do: Tasks.decide(request, code, d["decision"])
    end

    :ok
  end

  defp request_for(state, account) do
    existing =
      Repo.one(
        from(r in PrivacyRequest, where: r.reference == ^state["reference"], lock: "FOR UPDATE")
      )

    request =
      existing ||
        %PrivacyRequest{
          reference: state["reference"],
          kind: "erasure",
          channel: "admin",
          results: %{},
          review_reasons: []
        }

    saved =
      request
      |> Ecto.Changeset.change(
        status: status(request, state),
        account_id: link(request, account, state),
        account_hash: state["account_hash"],
        received_at: request.received_at || time(state["received_at"]),
        due_at: request.due_at || time(state["due_at"]),
        restricted_at: request.restricted_at || time(state["restricted_at"]) || now(),
        executed_at: request.executed_at || time(state["executed_at"]),
        review_due_at: if(state["stage"] == "separable", do: time(state["review_due_at"])),
        review_reasons: Enum.uniq(request.review_reasons ++ state["reviews"]),
        results: results(request.results, state)
      )
      |> Repo.insert_or_update!()

    {saved, existing == nil}
  end

  defp status(%{status: "closed"}, _state), do: "closed"
  defp status(_request, %{"stage" => "restricted"}), do: "restricted"
  defp status(_request, %{"stage" => "separable"}), do: "needs_review"
  defp status(_request, %{"stage" => "final"}), do: "executed"

  # The account may already have another open erasure in this copy; the hash still names it here.
  defp link(_request, nil, _state), do: nil

  defp link(request, account, _state) do
    case Requests.open_erasure(account.id) do
      %PrivacyRequest{id: id} when id != request.id -> nil
      _ -> account.id
    end
  end

  defp results(results, state) do
    restored =
      Map.new(state["decisions"], fn {code, d} -> {code, Map.put(d, "restored", true)} end)

    results
    |> Map.merge(%{
      "restored_from_ledger" => true,
      "review" => Map.merge(results["review"] || %{}, restored)
    })
    |> then(fn r ->
      if state["stage"] == "restricted",
        do: r,
        else: Map.put(r, "profile", %{"count" => 1, "action" => state["outcome"]})
    end)
  end

  defp account_for(%{"account_hash" => hash, "reference" => reference} = state) do
    pseudonym = "erased-#{String.downcase(reference)}@erased.invalid"

    case Repo.one(Ledger.by_hash(hash)) do
      %Account{email: ^pseudonym} when :erlang.map_get("outcome", state) == "pseudonymized" -> nil
      other -> other
    end
  end

  defp time(nil), do: nil

  defp time(iso) do
    {:ok, t, _} = DateTime.from_iso8601(iso)
    DateTime.truncate(t, :second)
  end

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)
end
