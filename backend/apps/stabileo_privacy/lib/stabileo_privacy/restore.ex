defmodule StabileoPrivacy.Restore do
  @moduledoc """
  After a backup is restored, and before anything else runs against it: brings the lines this
  database lacks from the register, and takes every request they tell of to where it had got, with
  its dates, decisions and tasks, by the same steps as the first time.

  An intent without an outcome erases nothing: its account comes back restricted and its request
  waits for a person; it is answered in `uncertain`, also when nothing had to be replayed, until a
  later step of that request is done. For the same reason no execution stays ordered.

  It only reads the register, so credentials that cannot write it are enough. A restored copy stays
  closed after it until `StabileoPrivacy.Register.reopen/1`. Run it through `StabileoPrivacy.Release`
  as many times as needed.
  """

  import Ecto.Query

  alias StabileoPrivacy.{Erasure, Impact, Ledger, Register, Requests, Tasks}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{Account, PrivacyRequest}

  @doc "What `reconcile/0` would do, writing nothing: how many lines are missing and which requests."
  def plan do
    with {:ok, lines} <- lacking(),
         {:ok, known} <- Ledger.read() do
      brought =
        for {_seq, line, _where} <- lines, {:ok, entry} <- [Ledger.verify(line)], do: entry

      requests =
        for state <- Ledger.unapplied(known ++ brought),
            do: Map.take(state, ~w(reference stage outcome uncertain))

      {:ok, %{lines: length(lines), requests: requests}}
    end
  end

  def reconcile do
    with {:ok, lines} <- lacking() do
      {:ok, :ok} = Repo.transaction(fn -> bring(lines) end)
      {:ok, entries} = Ledger.read()
      states = Ledger.unapplied(entries)
      Enum.each(states, &replay_all/1)
      verify(length(states))
    end
  end

  defp lacking do
    case Register.compare() do
      :ok -> {:ok, []}
      {:error, :restored_copy} -> {:ok, []}
      {:restore_needed, lines} -> {:ok, lines}
      {:first_use, _line} -> {:error, :register_never_used}
      error -> error
    end
  end

  defp bring(lines) do
    outside = for {seq, line, :outside} <- lines, do: {seq, line}
    unpublished = for {seq, line, :unpublished} <- lines, do: {seq, line}
    :ok = Ledger.import!(outside, now())
    Ledger.import!(unpublished, nil)
  end

  defp replay_all(state), do: {:ok, _} = Repo.transaction(fn -> replay(state) end)

  defp verify(replayed) do
    case Register.compare() do
      :ok -> summary(replayed, false)
      {:error, :restored_copy} -> summary(replayed, true)
      other -> {:error, {:not_reconciled, other}}
    end
  end

  defp summary(replayed, restored?) do
    if restored?, do: forget_orders()
    {:ok, entries} = Ledger.read()

    {:ok,
     %{
       replayed: replayed,
       uncertain: Ledger.uncertain(),
       entries: length(Ledger.latest(entries)),
       reopen: restored?
     }}
  end

  defp forget_orders do
    for request <- Erasure.waiting(),
        do:
          request
          |> Ecto.Changeset.change(results: Map.delete(request.results, "ordered"))
          |> Repo.update!()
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
    |> Map.delete("ordered")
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
