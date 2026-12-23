defmodule StabileoPrivacy.Ledger do
  @moduledoc """
  The record of erasures kept outside the database, so a restored backup can be cleaned even when
  the whole database went back to before the request. Signed JSON lines, each numbered and chained
  to the one before: the reference, the account id's SHA-256, the stage, the outcome, the dates,
  and each review decision with the ids it erased. No email, name or free text.

  An erasure writes its intent, synced to disk, as the last thing before its COMMIT, and cannot
  commit without it; `confirm/1` follows the COMMIT. An intent nobody confirmed is uncertain: if
  the database has its operation it is confirmed, and if not it is never carried out on its own,
  only held as a restriction for a person to decide.

  A second file, the witness, keeps the number and signature of the last line. A ledger behind its
  witness is an old copy. It also keeps when a node last had both in use (`beat/0`): after a longer
  silence than `max_silence/0` the machine may be an old snapshot of itself, which nothing inside
  it can rule out, and `recent/0` answers `:external_check_needed` until `verify_external/1`
  compares the ledger with the copy kept elsewhere. Both files are created once, by `init/1`, and never again: neither a
  missing file nor a missing directory is replaced.

  `config :stabileo_privacy, :ledger`: `path`, `witness`, `key`, `previous_keys` (accepted for
  reading only), `separate_device` (the directory has to be a mounted volume) and, for dev and
  test, `auto_init`.
  """

  import Ecto.Query

  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{Account, PrivacyRequest}

  @max_silence 3600

  @ranks %{"restricted" => 1, "separable" => 2, "final" => 3}

  def configured?, do: is_binary(path()) and is_binary(key())
  def exists?, do: configured?() and File.exists?(path())

  defp config, do: Application.get_env(:stabileo_privacy, :ledger) || []
  defp path, do: config()[:path]
  defp witness, do: config()[:witness]
  defp key, do: config()[:key]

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

  # -- writing

  @doc """
  The last step of an erasure's transaction. Marks the request with a new operation and writes the
  intent; `{:error, reason}` means it is not on disk and the caller must roll back. A ledger that
  is not configured is accepted only where the gate is off (dev and test).
  """
  def intend(%PrivacyRequest{} = request) do
    op = Ecto.UUID.generate()
    marked = Ecto.Changeset.change(request, results: Map.put(request.results, "ledger_op", op))

    cond do
      not configured?() and not StabileoRepo.Hold.required?() -> {:ok, request}
      not Repo.in_transaction?() -> {:error, :not_in_transaction}
      true -> request |> Map.put(:results, marked.changes.results) |> write_intent(marked, op)
    end
  end

  defp write_intent(request, marked, op) do
    case entry_for(request) do
      nil ->
        {:ok, request}

      entry ->
        saved = Repo.update!(marked)
        with :ok <- append(Map.merge(entry, %{"op" => op, "phase" => "intent"})), do: {:ok, saved}
    end
  end

  @doc """
  After the COMMIT: confirms the request's last operation, or records its restriction. Safe to
  repeat. An error leaves the database as it is, and `check/0` finishes it later.
  """
  def confirm(%PrivacyRequest{} = request) do
    entry = entry_for(request)

    cond do
      not configured?() -> {:error, :ledger_unconfigured}
      entry == nil -> :ok
      true -> locked(fn -> confirm_locked(request, entry) end)
    end
  end

  defp confirm_locked(request, entry) do
    with {:ok, entries} <- read() do
      {confirmed, open} = fold(entries)
      op = request.results["ledger_op"]

      cond do
        covers?(confirmed[request.reference], entry) ->
          :ok

        intent = open[op] ->
          append(%{"type" => "erasure", "phase" => "done", "op" => intent["op"]})

        entry["stage"] == "restricted" ->
          append(Map.put(entry, "phase", "done"))

        true ->
          {:error, {:ledger_stale, [request.reference]}}
      end
    end
  end

  # One writer at a time, across processes and nodes: the lock is the database's. Inside an
  # erasure it is held until its COMMIT, so nobody sees an intent whose outcome is being decided.
  defp locked(fun) do
    {:ok, result} =
      Repo.transaction(fn ->
        Repo.query!("SELECT pg_advisory_xact_lock(hashtext('privacy-ledger'))")
        fun.()
      end)

    result
  end

  defp append(entry), do: locked(fn -> with({:ok, state} <- load(), do: write(state, entry)) end)

  defp write(%{last: last, size: size}, entry) do
    entry = Map.merge(entry, %{"seq" => last.seq + 1, "prev" => last.mac, "at" => iso(now())})
    {line, mac} = sign(entry)

    with {:ok, file} <- :file.open(path(), [:read, :write, :raw, :binary]) |> unwritable(),
         :ok <- put(file, size, line) |> unwritable(),
         do: write_witness(entry["seq"], mac)
  end

  # A line cut by a crash was never synced, so nothing depends on it: the next one replaces it.
  defp put(file, size, line) do
    with {:ok, _} <- :file.position(file, size),
         :ok <- :file.truncate(file),
         :ok <- :file.write(file, line),
         :ok <- :file.sync(file) do
      :file.close(file)
    else
      error ->
        :file.position(file, size)
        :file.truncate(file)
        :file.close(file)
        error
    end
  end

  defp unwritable({:error, reason}), do: {:error, {:ledger_unwritable, reason}}
  defp unwritable(result), do: result

  defp write_witness(seq, mac, at \\ seen_at()) do
    if witness() do
      {line, _} = sign(%{"type" => "witness", "seq" => seq, "mac" => mac, "at" => at})
      next = witness() <> ".next"

      with {:ok, file} <- :file.open(next, [:write, :raw, :binary]),
           :ok <- :file.write(file, line),
           :ok <- :file.sync(file),
           :ok <- :file.close(file),
           :ok <- :file.rename(next, witness()) do
        :ok
      else
        {:error, reason} -> {:error, {:witness_unwritable, reason}}
      end
    else
      :ok
    end
  end

  # A silence already too long stays written until the external copy is compared, whatever else
  # is recorded meanwhile, so neither a restart nor a reconciliation clears it.
  defp seen_at do
    case last_seen() do
      {:ok, at} -> iso(if silent?(at), do: at, else: now())
      :none -> iso(now())
    end
  end

  defp last_seen do
    with path when is_binary(path) <- witness(),
         {:ok, content} <- File.read(path),
         {:ok, %{"at" => at}, _} <- verify(String.trim_trailing(content, "\n")),
         {:ok, at, _} <- DateTime.from_iso8601(at),
         do: {:ok, at},
         else: (_ -> :none)
  end

  defp silent?(at), do: abs(DateTime.diff(now(), at)) > @max_silence

  @doc "Seconds without a node after which the ledger has to be compared with its external copy."
  def max_silence, do: @max_silence

  @doc "Notes that a node is using the files now. Run every few minutes by an open node."
  def beat,
    do: locked(fn -> with({:ok, %{last: l}} <- load(), do: write_witness(l.seq, l.mac)) end)

  @doc "`:external_check_needed` when erasures are recorded and no node used the files for too long."
  def recent do
    with path when is_binary(path) <- witness(),
         {:ok, %{last: %{seq: seq}}} when seq > 0 <- load(),
         {:ok, at} <- last_seen(),
         true <- silent?(at) do
      {:error, :external_check_needed}
    else
      _ -> :ok
    end
  end

  @doc """
  `head` is the newest line of the copy kept outside the machine, as `head_line/0` writes it
  (`"42 9f3c…"`). This ledger has to contain it; then the silence is over. An external copy that
  is ahead means this machine is the old one: put that copy in place first.
  """
  def verify_external(head) do
    case Regex.run(~r/\A(?:ledger line )?(\d+) ([0-9a-f]{16,64})\z/, trim(head)) do
      [_, seq, mac] -> locked(fn -> compare_external(String.to_integer(seq), mac) end)
      nil -> {:error, :invalid_head}
    end
  end

  defp compare_external(seq, mac) do
    with {:ok, %{last: last, macs: macs}} <- load(),
         :ok <- contains(last, macs, seq, mac),
         path when is_binary(path) <- witness() || :ok,
         do: write_witness(last.seq, last.mac, iso(now()))
  end

  defp contains(%{seq: last}, _macs, seq, _mac) when seq > last,
    do: {:error, :external_copy_ahead}

  defp contains(_last, macs, seq, mac),
    do: if(String.starts_with?(macs[seq], mac), do: :ok, else: {:error, :ledger_diverged})

  defp trim(head), do: if(is_binary(head), do: String.trim(head), else: "")

  # -- creating

  @doc """
  Creates the ledger and its witness, once, by an operator (`StabileoPrivacy.Release`). The
  directories have to exist. Refuses when either file does, or when the database already has
  erasures: then the ledger was lost, and `accept_loss: true` is the operator saying that no copy
  of it is left. That keeps the old files aside and writes what the database still knows.
  """
  def init(opts \\ []) do
    known = if opts[:accept_loss], do: [], else: recorded()

    cond do
      not configured?() -> {:error, :ledger_unconfigured}
      opts[:accept_loss] -> recreate()
      File.exists?(path()) or (witness() && File.exists?(witness())) -> {:error, :ledger_exists}
      known != [] -> {:error, :erasures_recorded}
      true -> genesis()
    end
  end

  defp recreate do
    stamp = Calendar.strftime(now(), "%Y%m%dT%H%M%S")

    for file <- [path(), witness()],
        file && File.exists?(file),
        do: File.rename!(file, "#{file}.#{stamp}")

    with :ok <- genesis(),
         do: each(recorded(), &append(Map.put(entry_for(&1), "phase", "done")))
  end

  defp genesis do
    {line, mac} =
      sign(%{"type" => "genesis", "seq" => 0, "id" => Ecto.UUID.generate(), "at" => iso(now())})

    with :ok <- device(),
         {:ok, file} <- :file.open(path(), [:write, :exclusive, :raw, :binary]) |> unwritable(),
         :ok <- put(file, 0, line) |> unwritable(),
         :ok <- File.chmod(path(), 0o600),
         do: write_witness(0, mac)
  end

  @doc "Signs every line again with the current key, after which `previous_keys` can go."
  def resign, do: locked(fn -> with({:ok, %{entries: all}} <- load(), do: rewrite(all)) end)

  defp rewrite(entries) do
    {lines, last} = Enum.map_reduce(entries, nil, &resigned/2)
    next = path() <> ".next"

    with :ok <- File.write(next, lines, [:sync]) |> unwritable(),
         :ok <- File.chmod(next, 0o600) |> unwritable(),
         :ok <- File.rename(next, path()) |> unwritable(),
         do: write_witness(last.seq, last.mac)
  end

  defp resigned(entry, prev) do
    {line, mac} = sign(if prev, do: Map.put(entry, "prev", prev.mac), else: entry)
    {line, %{seq: entry["seq"], mac: mac}}
  end

  # -- reading

  @doc "Every entry after the first line, in file order."
  def read do
    with {:ok, %{entries: [_genesis | entries]}} <- load(), do: {:ok, entries}
  end

  @doc "Whether the files are there, intact, current and writable, touching neither."
  def preflight do
    with {:ok, _} <- load(),
         :ok <- access(path(), :ledger_unwritable),
         do: if(witness(), do: access(witness(), :witness_unwritable), else: :ok)
  end

  defp access(file, error) do
    case File.stat(file) do
      {:ok, %{access: :read_write}} -> :ok
      _ -> {:error, error}
    end
  end

  @doc "What to write down next to a copy of the ledger to recognize it later."
  def head_line do
    case load() do
      {:ok, %{last: last}} -> "ledger line #{last.seq} #{String.slice(last.mac, 0, 16)}"
      _ -> "no ledger"
    end
  end

  defp load do
    cond do
      not configured?() ->
        {:error, :ledger_unconfigured}

      File.exists?(path()) ->
        with :ok <- device(),
             {:ok, content} <- readable(File.read(path())),
             {:ok, state} <- parse(content),
             :ok <- witnessed(state),
             do: {:ok, state}

      config()[:auto_init] == true ->
        with(:ok <- genesis(), do: load())

      true ->
        {:error, :ledger_missing}
    end
  end

  defp readable({:error, reason}), do: {:error, {:ledger_unreadable, reason}}
  defp readable(ok), do: ok

  # A mount that is missing leaves an ordinary directory on the root volume in its place.
  defp device do
    if config()[:separate_device] do
      with {:ok, %{major_device: dir}} <- File.stat(Path.dirname(path())),
           {:ok, %{major_device: root}} when root != dir <- File.stat("/"),
           do: :ok,
           else: (_ -> {:error, :ledger_not_mounted})
    else
      :ok
    end
  end

  defp parse(content) do
    complete =
      case :binary.matches(content, "\n") do
        [] -> 0
        matches -> elem(List.last(matches), 0) + 1
      end

    content
    |> binary_part(0, complete)
    |> String.split("\n", trim: true)
    |> Enum.with_index()
    |> Enum.reduce_while({[], %{seq: -1, mac: nil}, %{}}, fn {line, n}, {acc, last, macs} ->
      with {:ok, entry, mac} <- verify(line),
           true <- entry["seq"] == n and entry["prev"] == last.mac,
           true <- entry["type"] == "genesis" == (n == 0) do
        {:cont, {[entry | acc], %{seq: n, mac: mac}, Map.put(macs, n, mac)}}
      else
        _ -> {:halt, {:error, {:ledger_tampered, n + 1}}}
      end
    end)
    |> case do
      {:error, _} = error ->
        error

      {[], _, _} ->
        {:error, :ledger_without_genesis}

      {acc, last, macs} ->
        {:ok, %{entries: Enum.reverse(acc), last: last, macs: macs, size: complete}}
    end
  end

  defp witnessed(%{last: last, macs: macs}) do
    with path when is_binary(path) <- witness(),
         {:ok, content} <- File.read(path),
         {:ok, %{"type" => "witness", "seq" => seq, "mac" => mac}, _} <-
           verify(String.trim_trailing(content, "\n")) do
      cond do
        seq > last.seq -> {:error, {:ledger_stale, last.seq}}
        macs[seq] != mac -> {:error, :ledger_diverged}
        true -> :ok
      end
    else
      nil -> :ok
      {:error, :enoent} -> {:error, :witness_missing}
      _ -> {:error, :witness_unreadable}
    end
  end

  defp sign(entry) do
    json = Jason.encode!(entry)
    mac = mac(json, key())
    {json <> "\t" <> mac <> "\n", mac}
  end

  defp verify(line) do
    with [json, given] <- String.split(line, "\t"),
         true <- Enum.any?(keys(), &Plug.Crypto.secure_compare(mac(json, &1), given)),
         {:ok, %{} = entry} <- Jason.decode(json) do
      {:ok, entry, given}
    else
      _ -> :error
    end
  end

  defp keys, do: [key() | List.wrap(config()[:previous_keys])]
  defp mac(json, key), do: :crypto.mac(:hmac, :sha256, key, json) |> Base.encode16(case: :lower)

  # -- comparing

  @doc """
  How far each request got, in the order the file first named them. `"uncertain" => true` marks
  one whose last intent nobody confirmed: it stays at the stage confirmed before, at least
  restricted, and is uncertain until a later operation on it is confirmed.
  """
  def latest(entries) do
    {confirmed, open} = fold(entries)

    intents =
      open
      |> Map.values()
      |> Enum.reject(&covers?(confirmed[&1["reference"]], &1))
      |> Enum.sort_by(& &1["seq"])
      |> Map.new(&{&1["reference"], &1})

    entries
    |> Enum.map(& &1["reference"])
    |> Enum.reject(&is_nil/1)
    |> Enum.uniq()
    |> Enum.map(fn reference ->
      state = confirmed[reference]
      intent = intents[reference]

      cond do
        intent == nil -> state
        state == nil -> Map.merge(intent, uncertain(intent))
        true -> Map.merge(state, %{"uncertain" => true, "op" => intent["op"]})
      end
    end)
    |> Enum.reject(&is_nil/1)
  end

  defp uncertain(_intent),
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

      %{"phase" => "done"} = entry, {confirmed, open} ->
        {intent, open} = Map.pop(open, entry["op"], %{})
        state = Map.merge(entry, intent)
        open = without_older(open, intent)
        kept = confirmed[state["reference"]]

        confirmed =
          if covers?(kept, state),
            do: confirmed,
            else: Map.put(confirmed, state["reference"], state)

        {confirmed, open}

      _other, acc ->
        acc
    end)
  end

  # A confirmed operation carries everything the request had decided, so it settles any earlier
  # attempt left without confirmation. A restriction written down late has no intent and does not.
  defp without_older(open, %{"seq" => seq, "reference" => reference}),
    do: Map.reject(open, fn {_op, i} -> i["reference"] == reference and i["seq"] < seq end)

  defp without_older(open, _no_intent), do: open

  @doc "References whose last erasure step may or may not have happened, for a person to resolve."
  def uncertain do
    with true <- configured?(), {:ok, entries} <- read() do
      for %{"uncertain" => true, "reference" => reference} <- latest(entries), do: reference
    else
      _ -> []
    end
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
  Compares the file with the database, finishes what only lacked its confirmation, and proves that
  this process can write both files.

  - `:ok`: they agree.
  - `{:restore_needed, states}`: the file remembers what the database does not: a restored copy.
  - `{:error, reason}`: the ledger cannot answer: not configured, missing, unreadable, unwritable,
    not mounted, tampered, behind its witness, or behind the database.
  """
  def check do
    locked(fn ->
      with {:ok, state} <- load(),
           :ok <- probe(state) do
        [_genesis | entries] = state.entries
        requests = Map.new(recorded(), &{&1.reference, &1})
        confirm_known(entries, requests)
      end
    end)
  end

  defp probe(%{last: last, size: size}) do
    with {:ok, file} <- :file.open(path(), [:read, :write, :raw, :binary]) |> unwritable(),
         {:ok, _} <- :file.position(file, size),
         :ok <- :file.truncate(file) |> unwritable(),
         :ok <- :file.sync(file) |> unwritable(),
         :ok <- :file.close(file),
         do: write_witness(last.seq, last.mac)
  end

  defp confirm_known(entries, requests) do
    {_confirmed, open} = fold(entries)

    committed =
      for {op, intent} <- open,
          request = requests[intent["reference"]],
          request.results["ledger_op"] == op,
          do: op

    with :ok <- each(committed, &append(%{"type" => "erasure", "phase" => "done", "op" => &1})),
         {:ok, entries} <- if(committed == [], do: {:ok, entries}, else: read()) do
      states = latest(entries)

      case Enum.reject(states, &applied?(&1, requests[&1["reference"]])) do
        [] -> remember_missing(states, requests)
        pending -> {:restore_needed, pending}
      end
    end
  end

  # An erasure never commits without its intent, so one the file does not know means the file is an
  # old copy. A restriction may: it protects the person even when the ledger cannot be written.
  defp remember_missing(states, requests) do
    known = Map.new(states, &{&1["reference"], &1})

    missing =
      for {reference, request} <- requests,
          entry = entry_for(request),
          not covers?(known[reference], entry),
          do: {request, entry}

    case Enum.reject(missing, fn {_request, entry} -> entry["stage"] == "restricted" end) do
      [] ->
        each(missing, fn {_request, entry} -> append(Map.put(entry, "phase", "done")) end)

      ahead ->
        {:error, {:ledger_stale, Enum.map(ahead, fn {request, _} -> request.reference end)}}
    end
  end

  defp each(items, fun) do
    Enum.reduce_while(items, :ok, fn item, :ok ->
      case fun.(item) do
        :ok -> {:cont, :ok}
        error -> {:halt, error}
      end
    end)
  end

  defp recorded do
    if migrated?(), do: recorded_requests(), else: []
  end

  defp migrated? do
    %{rows: [[table]]} = Repo.query!("SELECT to_regclass('privacy_requests')::text")
    table != nil
  end

  defp recorded_requests do
    from(r in PrivacyRequest,
      where: r.kind == "erasure" and not is_nil(r.account_hash),
      where: r.status in ~w(restricted needs_review executed closed)
    )
    |> Repo.all()
    |> Enum.filter(&entry_for/1)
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
      where: fragment("encode(sha256(convert_to(?::text, 'UTF8')), 'hex')", a.id) == ^hash
    )
  end

  @doc "Whether the ledger remembers all of this request: `recorded`, `unconfirmed`, `missing` or `none`."
  def coverage(%PrivacyRequest{} = request) do
    entry = entry_for(request)

    with true <- configured?() and entry != nil,
         {:ok, entries} <- read() do
      {confirmed, open} = fold(entries)

      cond do
        covers?(confirmed[request.reference], entry) -> "recorded"
        Map.has_key?(open, request.results["ledger_op"]) -> "unconfirmed"
        true -> "missing"
      end
    else
      false -> "none"
      {:error, _} -> "missing"
    end
  end

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)
end
