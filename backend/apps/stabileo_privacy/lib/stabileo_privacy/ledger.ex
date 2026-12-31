defmodule StabileoPrivacy.Ledger do
  @moduledoc """
  The record of erasures: signed lines, each numbered and chained to the one before, with the
  reference, the account id's SHA-256, the stage, the outcome, the dates and each review decision
  with the ids it erased. No email, name or free text.

  Each line is a row of `privacy_ledger_entries`, inserted in the same transaction as the change it
  tells, so the ledger and the database never disagree. `StabileoPrivacy.Register` copies the rows
  to a storage outside the machine, which is what a restored backup is compared with.

  An erasure takes two transactions. The first records the intent, which has to be in the register
  before the second one erases and records what was done. An intent followed by neither `done` nor
  `void` is uncertain when it comes back in a restored copy: it is never carried out on its own,
  only held as a restriction for a person to decide.

  `config :stabileo_privacy, :register`: `key` signs, `previous_keys` only read.
  """

  import Ecto.Query

  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{Account, PrivacyLedgerEntry, PrivacyRequest}

  @ranks %{"restricted" => 1, "separable" => 2, "final" => 3}

  def config, do: Application.get_env(:stabileo_privacy, :register) || []
  def configured?, do: is_binary(config()[:key]) and config()[:store] != nil

  # -- what a request says of itself

  @doc "The entry for a request at the stage it reached, or nil when there is nothing to remember."
  def entry_for(%PrivacyRequest{kind: "erasure", account_hash: hash} = request)
      when is_binary(hash) do
    case stage(request) do
      nil ->
        nil

      stage ->
        %{
          "type" => "erasure",
          "reference" => request.reference,
          "account_hash" => hash,
          "stage" => stage,
          "outcome" => get_in(request.results, ["profile", "action"]) || "none",
          "decisions" => decisions(request.results),
          "reviews" => request.review_reasons,
          "received_at" => iso(request.received_at),
          "due_at" => iso(request.due_at),
          "review_due_at" => iso(request.review_due_at),
          "restricted_at" => iso(request.restricted_at),
          "executed_at" => iso(request.executed_at)
        }
    end
  end

  def entry_for(_request), do: nil

  defp stage(%{status: "restricted"}), do: "restricted"
  defp stage(%{status: "needs_review"}), do: "separable"

  defp stage(%{status: s, executed_at: at}) when s in ~w(executed closed) and at != nil,
    do: "final"

  defp stage(_request), do: nil

  defp decisions(%{"review" => review}) when is_map(review),
    do:
      Map.new(review, fn {code, d} ->
        {code, Map.take(d, ~w(decision basis decided_at erased))}
      end)

  defp decisions(_results), do: %{}

  defp iso(nil), do: nil
  defp iso(at), do: DateTime.to_iso8601(at)

  # -- writing, always inside the transaction of what it tells

  @doc "Records that `step` is about to happen to a request and answers the operation it names."
  def intend!(%PrivacyRequest{} = request, step) do
    op = Ecto.UUID.generate()
    intent = %{"phase" => "intent", "op" => op, "step" => step}
    request |> entry_for() |> Map.merge(intent) |> append!()
    op
  end

  @doc "The operation of `step` that a request already has open, if any."
  def open_operation(%PrivacyRequest{reference: reference}, step) do
    lock()
    {:ok, entries} = read()
    {_confirmed, open} = fold(entries)

    Enum.find_value(open, fn {op, intent} ->
      if intent["reference"] == reference and intent["step"] == step, do: op
    end)
  end

  @doc "Records where the request got, settling the operation `op` when it has one."
  def record!(%PrivacyRequest{} = request, op \\ nil) do
    entry = entry_for(request)

    if configured?() and entry != nil do
      entry
      |> Map.put("phase", "done")
      |> Map.merge(if op, do: %{"op" => op}, else: %{})
      |> append!()
    end

    request
  end

  @doc "Records that an operation did not happen and will not."
  def void!(%PrivacyRequest{reference: reference}, op),
    do: append!(%{"type" => "erasure", "phase" => "void", "op" => op, "reference" => reference})

  @doc "The first line of a ledger: which register it is, and for which environment."
  def genesis_line do
    sign(%{
      "type" => "genesis",
      "seq" => 0,
      "id" => Ecto.UUID.generate(),
      "environment" => config()[:environment],
      "at" => iso(now())
    })
  end

  # One writer at a time, across processes and nodes, until the caller's transaction ends: numbers
  # have no gaps, and a line is visible only after every line before it.
  defp lock, do: Repo.query!("SELECT pg_advisory_xact_lock(hashtext('privacy-ledger'))")

  defp append!(entry) do
    if not Repo.in_transaction?(), do: raise("a ledger entry needs the transaction it tells of")
    lock()

    last =
      Repo.one(from(e in PrivacyLedgerEntry, order_by: [desc: e.seq], limit: 1)) ||
        raise "the privacy ledger has no first line; see docs/privacy/restore.md"

    seq = last.seq + 1

    line =
      sign(Map.merge(entry, %{"seq" => seq, "prev" => mac_of(last.line), "at" => iso(now())}))

    Repo.insert!(%PrivacyLedgerEntry{seq: seq, line: line})
  end

  @doc "Puts lines verified by `chain/2` in the database, as already in the register or not."
  def import!(lines, published_at) do
    lock()

    for {seq, line} <- lines,
        do: Repo.insert!(%PrivacyLedgerEntry{seq: seq, line: line, published_at: published_at})

    :ok
  end

  # -- lines

  def sign(entry) do
    json = Jason.encode!(entry)
    json <> "\t" <> mac(json, config()[:key]) <> "\n"
  end

  @doc "The entry of a line signed with the current key or a previous one."
  def verify(line) do
    with [json, given] <- line |> String.trim_trailing("\n") |> String.split("\t"),
         true <- Enum.any?(keys(), &Plug.Crypto.secure_compare(mac(json, &1), given)),
         {:ok, %{} = entry} <- Jason.decode(json) do
      {:ok, entry}
    else
      _ -> :error
    end
  end

  @doc "The signature a line ends with, which the next one names."
  def mac_of(line), do: line |> String.trim_trailing("\n") |> String.split("\t") |> List.last()

  defp keys, do: [config()[:key] | List.wrap(config()[:previous_keys])]
  defp mac(json, key), do: :crypto.mac(:hmac, :sha256, key, json) |> Base.encode16(case: :lower)

  @doc """
  The entries of `{seq, line}` pairs that follow `{seq, mac}` (`{-1, nil}` for the beginning), or
  the number of the first one that is altered, unsigned or out of its place.
  """
  def chain(lines, last \\ {-1, nil}) do
    Enum.reduce_while(lines, {:ok, [], last}, fn {seq, line}, {:ok, acc, {before, prev}} ->
      with true <- seq == before + 1,
           {:ok, entry} <- verify(line),
           true <- entry["seq"] == seq and entry["prev"] == prev,
           true <- entry["type"] == "genesis" == (seq == 0) do
        {:cont, {:ok, [entry | acc], {seq, mac_of(line)}}}
      else
        _ -> {:halt, {:error, {:ledger_tampered, seq}}}
      end
    end)
    |> case do
      {:ok, entries, last} -> {:ok, Enum.reverse(entries), last}
      error -> error
    end
  end

  # -- reading

  @doc "Every row, in order; none when the tables are not there yet."
  def rows do
    if migrated?(), do: Repo.all(from(e in PrivacyLedgerEntry, order_by: e.seq)), else: []
  end

  @doc "Whether this database has the tables of this release."
  def migrated? do
    %{rows: [[table]]} = Repo.query!("SELECT to_regclass('privacy_ledger_entries')::text")
    table != nil
  end

  @doc "Every entry after the first line, in order."
  def read do
    with {:ok, entries, _last} <- rows() |> pairs() |> chain(), do: {:ok, Enum.drop(entries, 1)}
  end

  def pairs(rows), do: Enum.map(rows, &{&1.seq, &1.line})

  @doc "What to write down to recognize this point of the ledger later."
  def head_line do
    case List.last(rows()) do
      nil -> "no ledger"
      row -> "ledger line #{row.seq} #{row.line |> mac_of() |> String.slice(0, 16)}"
    end
  end

  # -- comparing

  @doc """
  How far each request got, in the order the ledger first named them. `"uncertain" => true` marks
  one with an operation neither done nor void: it stays at the stage recorded before, at least
  restricted, until a later operation on it is done.
  """
  def latest(entries) do
    {confirmed, open} = fold(entries)

    intents =
      open |> Map.values() |> Enum.sort_by(& &1["seq"]) |> Map.new(&{&1["reference"], &1})

    entries
    |> Enum.map(& &1["reference"])
    |> Enum.reject(&is_nil/1)
    |> Enum.uniq()
    |> Enum.map(fn reference ->
      state = confirmed[reference]
      intent = intents[reference]

      cond do
        intent == nil -> state
        state == nil -> Map.merge(intent, untouched())
        true -> Map.merge(state, %{"uncertain" => true, "step" => intent["step"]})
      end
    end)
    |> Enum.reject(&is_nil/1)
  end

  defp untouched,
    do: %{
      "uncertain" => true,
      "stage" => "restricted",
      "outcome" => "none",
      "decisions" => %{},
      "reviews" => [],
      "executed_at" => nil
    }

  defp fold(entries) do
    Enum.reduce(entries, {%{}, %{}}, fn
      %{"phase" => "intent", "op" => op} = entry, {confirmed, open} ->
        {confirmed, Map.put(open, op, entry)}

      %{"phase" => "void", "op" => op}, {confirmed, open} ->
        {confirmed, Map.delete(open, op)}

      %{"phase" => "done"} = entry, {confirmed, open} ->
        kept = confirmed[entry["reference"]]

        confirmed =
          if covers?(kept, entry),
            do: confirmed,
            else: Map.put(confirmed, entry["reference"], entry)

        {confirmed, settle(open, entry)}

      _other, acc ->
        acc
    end)
  end

  # What was done carries everything the request had decided, so it settles any earlier attempt.
  defp settle(open, %{"op" => _op, "reference" => reference}),
    do: Map.reject(open, fn {_op, intent} -> intent["reference"] == reference end)

  defp settle(open, _restriction), do: open

  @doc """
  References with an operation that may or may not have happened, for a person to resolve. One
  this node was ordered to finish, and will, is not among them.
  """
  def uncertain do
    with true <- configured?(), {:ok, entries} <- read() do
      open =
        for %{"uncertain" => true, "reference" => reference} <- latest(entries), do: reference

      open -- ordered(open)
    else
      _ -> []
    end
  end

  defp ordered(references) do
    Repo.all(
      from(r in PrivacyRequest,
        where: r.reference in ^references and r.status == "restricted",
        where: fragment("jsonb_exists(?, 'ordered')", r.results),
        select: r.reference
      )
    )
  end

  # Whether `a` is at least as far along as `b`.
  defp covers?(nil, _b), do: false

  defp covers?(a, b) do
    rank = @ranks[a["stage"]]
    other = @ranks[b["stage"]]
    rank > other or (rank == other and Enum.all?(b["decisions"], &decided?(a, &1)))
  end

  defp decided?(entry, {code, decision}),
    do:
      match?(
        %{"decision" => d} when d == :erlang.map_get("decision", decision),
        entry["decisions"][code]
      )

  @doc """
  The states the ledger records and the data does not show: a request missing or behind, or an
  account back, active or whole, after it was restricted or erased.
  """
  def unapplied(entries) do
    states = latest(entries)
    references = Enum.map(states, & &1["reference"])

    requests =
      from(r in PrivacyRequest, where: r.reference in ^references)
      |> Repo.all()
      |> Map.new(&{&1.reference, &1})

    Enum.reject(states, &applied?(&1, requests[&1["reference"]]))
  end

  defp applied?(_state, nil), do: false

  defp applied?(state, request) do
    case entry_for(request) do
      nil -> false
      entry -> covers?(entry, state) and contained?(entry["stage"], state["account_hash"])
    end
  end

  defp contained?("final", hash), do: not live_account?(hash)

  defp contained?(_stage, hash),
    do: not Repo.exists?(from(a in by_hash(hash), where: a.is_active or is_nil(a.restricted_at)))

  @doc "Whether an account with that hash exists, other than one already pseudonymized."
  def live_account?(hash),
    do:
      Repo.exists?(from(a in by_hash(hash), where: not like(a.email, "erased-%@erased.invalid")))

  @doc "The accounts, one at most, whose id has that hash."
  def by_hash(hash) do
    from(a in Account,
      where: fragment("encode(sha256(?::text::bytea), 'hex')", a.id) == ^hash
    )
  end

  @doc """
  Whether a restored copy would remember all of this request: `recorded` when the register has it,
  `unconfirmed` while only this database does, `missing` or `none`.
  """
  def coverage(%PrivacyRequest{} = request) do
    entry = entry_for(request)

    if configured?() and entry != nil do
      rows = rows()

      cond do
        reached?(Enum.filter(rows, & &1.published_at), request, entry) -> "recorded"
        reached?(rows, request, entry) -> "unconfirmed"
        true -> "missing"
      end
    else
      "none"
    end
  end

  defp reached?(rows, request, entry) do
    case rows |> pairs() |> chain() do
      {:ok, entries, _} ->
        entries |> fold() |> elem(0) |> Map.get(request.reference) |> covers?(entry)

      {:error, _} ->
        false
    end
  end

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)
end
