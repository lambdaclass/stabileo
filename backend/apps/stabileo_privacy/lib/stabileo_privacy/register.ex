defmodule StabileoPrivacy.Register do
  @moduledoc """
  The copy of the ledger kept outside the machine (`StabileoPrivacy.Store`), which is what a
  restored database is compared with.

  - `entries/<number>`: one object per line of the ledger, written once. The bucket has to refuse
    to overwrite or delete them (`protected/0` proves it with `entries/canary`).
  - `head`: a token this database issued, and the last line it had. Every few minutes it changes.
    A head with a token this database never issued was written by a later state of it: then this one
    is a restored copy, however recent, and stays closed until `reopen/1`.

  Every write goes to the database first and here after it commits, outside any transaction. A write
  whose answer was lost is repeated: the object is there with the same content, or it is not.
  """

  import Ecto.Query

  alias StabileoPrivacy.{Continuity, Ledger}
  alias StabileoRepo.{Hold, Repo}
  alias StabileoRepo.Schemas.{PrivacyLedgerEntry, PrivacyRegisterState}

  @entries "entries/"
  @canary "entries/canary"
  @probe "probe"
  @head "head"

  @beat 300
  @late 900

  defp store, do: Ledger.config()[:store]
  defp environment, do: Ledger.config()[:environment]
  defp key(seq), do: @entries <> String.pad_leading(to_string(seq), 12, "0")

  # -- keeping it up to date

  @doc """
  Publishes the lines only this database has, in order, and moves the head when something was
  published or it is getting old. Without anything to do it does not touch the network. Any number
  of processes can run it at once.
  """
  def sync do
    cond do
      not Ledger.configured?() -> :ok
      not Hold.open?() -> {:error, :held}
      true -> with(:ok <- Continuity.save(), do: sync(pending()))
    end
  end

  defp sync(pending) do
    if pending == [] and fresh?(state(), @beat) do
      :ok
    else
      with {:ok, head} <- head(),
           :ok <- ours(head, state()),
           :ok <- each(pending, &publish/1),
           :ok <- advance(head),
           do: Continuity.save()
    end
  end

  defp pending,
    do: Repo.all(from(e in PrivacyLedgerEntry, where: is_nil(e.published_at), order_by: e.seq))

  defp publish(row) do
    case store().put(key(row.seq), row.line, if: :absent) do
      :ok -> mark([row.seq])
      {:error, reason} when reason in [:exists, :refused] -> already_there(row, reason)
      error -> error
    end
  end

  # A lock answers before the condition does, so a repeated write can be refused instead of found.
  defp already_there(row, reason) do
    case store().get(key(row.seq)) do
      {:ok, line, _tag} when line == row.line -> mark([row.seq])
      {:ok, _other, _tag} -> {:error, {:register_conflict, row.seq}}
      {:error, :not_found} -> {:error, reason}
      error -> error
    end
  end

  defp mark([]), do: :ok

  defp mark(seqs) do
    Repo.update_all(
      from(e in PrivacyLedgerEntry, where: e.seq in ^seqs and is_nil(e.published_at)),
      set: [published_at: now()]
    )

    :ok
  end

  defp advance(head) do
    token = issue(head)

    last =
      Repo.one!(
        from(e in PrivacyLedgerEntry,
          order_by: [desc: e.seq],
          limit: 1,
          where: not is_nil(e.published_at)
        )
      )

    line =
      Ledger.sign(%{
        "type" => "head",
        "token" => token,
        "seq" => last.seq,
        "mac" => Ledger.mac_of(last.line),
        "environment" => environment(),
        "at" => DateTime.to_iso8601(now())
      })

    case store().put(@head, line, if: if(head, do: {:tag, head.tag}, else: :absent)) do
      :ok -> settle(token)
      # Another process of this database moved it first.
      {:error, :exists} -> with({:ok, moved} <- head(), do: ours(moved, state()))
      error -> error
    end
  end

  # The token is in the database before it is outside, so a head can only be unknown to an older
  # copy. One already issued is used again until it is seen: there are never more than two.
  defp issue(head) do
    {:ok, token} =
      Repo.transaction(fn ->
        Repo.insert_all(
          PrivacyRegisterState,
          [%{id: 1, inserted_at: now(), updated_at: now()}],
          on_conflict: :nothing
        )

        state = Repo.one!(from(s in PrivacyRegisterState, lock: "FOR UPDATE"))
        seen? = head != nil and head.token == state.next_token
        token = if(seen?, do: nil, else: state.next_token) || Ecto.UUID.generate()

        state
        |> Ecto.Changeset.change(
          token: if(seen?, do: state.next_token, else: state.token),
          next_token: token
        )
        |> Repo.update!()

        token
      end)

    token
  end

  defp settle(token) do
    Repo.update_all(from(s in PrivacyRegisterState, where: s.next_token == ^token),
      set: [token: token, next_token: nil, beat_at: now(), updated_at: now()],
      inc: [beats: 1]
    )

    :ok
  end

  def state, do: if(Ledger.migrated?(), do: Repo.one(PrivacyRegisterState))

  defp fresh?(%{beat_at: %DateTime{} = at}, seconds), do: DateTime.diff(now(), at) < seconds
  defp fresh?(_state, _seconds), do: false

  # -- comparing, which writes nothing outside

  @doc """
  Compares the register with this database.

  - `:ok`: they agree and the head is ours.
  - `{:first_use, line}`: neither was ever used; the register only has its first line.
  - `{:restore_needed, lines}`: `{seq, line, where}` the database lacks, or none when it has them
    and its data does not show them.
  - `{:error, :restored_copy}`: nothing to replay, but a later state of this database existed.
  - `{:error, reason}`: the register or the ledger cannot answer.
  """
  def compare do
    if Ledger.configured?(), do: compare_configured(), else: {:error, :register_unconfigured}
  end

  # The order matters while a node is publishing: what the database had published before looking has
  # to be outside, and what is outside has to be in the database read after.
  defp compare_configured do
    published = published_up_to()

    with {:ok, head} <- head(),
         {:ok, listed} <- listed(),
         :ok <- complete(listed, head, published),
         rows = Ledger.rows(),
         {:ok, known, last} <- rows |> Ledger.pairs() |> Ledger.chain(),
         :ok <- equal(listed, rows),
         {:ok, beyond} <- beyond(listed, last),
         :ok <- same_environment(rows, beyond) do
      verdict(known, beyond, head)
    end
  end

  defp verdict([], [{0, line, :outside}], nil), do: {:first_use, line}
  defp verdict(_known, [_ | _] = beyond, _head), do: {:restore_needed, beyond}

  defp verdict([_genesis | known], [], head) do
    case Ledger.unapplied(known) do
      [] -> ours(head, state())
      _states -> {:restore_needed, []}
    end
  end

  defp published_up_to do
    if Ledger.migrated?(),
      do:
        Repo.one(
          from(e in PrivacyLedgerEntry, where: not is_nil(e.published_at), select: max(e.seq))
        ) || -1,
      else: -1
  end

  defp head do
    case store().get(@head) do
      {:ok, line, tag} ->
        env = environment()

        case Ledger.verify(line) do
          {:ok, %{"type" => "head", "environment" => ^env} = entry} ->
            {:ok, %{token: entry["token"], seq: entry["seq"], tag: tag, at: entry["at"]}}

          _ ->
            {:error, {:register_foreign, @head}}
        end

      {:error, :not_found} ->
        {:ok, nil}

      error ->
        error
    end
  end

  defp ours(nil, state) do
    if state == nil or state.token == nil,
      do: :ok,
      else: {:error, {:register_incomplete, @head}}
  end

  defp ours(%{token: token}, state) do
    if state != nil and token in [state.token, state.next_token],
      do: :ok,
      else: {:error, :restored_copy}
  end

  defp listed do
    with {:ok, objects} <- store().list(@entries) do
      entries = for %{key: key} = object <- objects, key != @canary, do: {number(key), object}

      case List.keyfind(entries, nil, 0) do
        {nil, object} -> {:error, {:register_foreign, object.key}}
        nil -> {:ok, Map.new(entries, fn {seq, object} -> {seq, object.md5} end)}
      end
    end
  end

  defp number(key) do
    case Regex.run(~r"\Aentries/(\d{12})\z", key) do
      [_, seq] -> String.to_integer(seq)
      nil -> nil
    end
  end

  defp complete(listed, head, published) do
    last = listed |> Map.keys() |> Enum.max(fn -> -1 end)
    expected = Enum.max([last, published, (head && head.seq) || -1])

    if expected < 0,
      do: {:error, :register_uninitialized},
      else: present(Enum.find(0..expected, &(not Map.has_key?(listed, &1))))
  end

  defp present(nil), do: :ok
  defp present(missing), do: {:error, {:register_incomplete, missing}}

  defp equal(listed, rows) do
    {there, _only_here} = Enum.split_with(rows, &Map.has_key?(listed, &1.seq))

    with :ok <- each(there, &same_content(&1, listed[&1.seq])) do
      there |> Enum.filter(&is_nil(&1.published_at)) |> Enum.map(& &1.seq) |> mark()
    end
  end

  defp same_content(row, md5) do
    if md5 == :crypto.hash(:md5, row.line) |> Base.encode16(case: :lower) do
      :ok
    else
      case store().get(key(row.seq)) do
        {:ok, line, _tag} when line == row.line -> :ok
        {:ok, _other, _tag} when row.seq == 0 -> {:error, {:register_foreign, key(0)}}
        {:ok, _other, _tag} -> {:error, {:register_conflict, row.seq}}
        error -> error
      end
    end
  end

  # What this database lacks: from outside, and then what the node had not published when it stopped.
  defp beyond(listed, {seq, _mac} = last) do
    missing = listed |> Map.keys() |> Enum.filter(&(&1 > seq)) |> Enum.sort()

    with {:ok, lines} <- fetch(missing),
         {:ok, _entries, {seq, _} = last} <- lines |> Ledger.chain(last) |> outside(),
         unpublished = Continuity.lines_after(seq),
         {:ok, _entries, _last} <- Ledger.chain(unpublished, last) do
      {:ok,
       Enum.map(lines, fn {seq, line} -> {seq, line, :outside} end) ++
         Enum.map(unpublished, fn {seq, line} -> {seq, line, :unpublished} end)}
    end
  end

  defp outside({:error, {:ledger_tampered, seq}}), do: {:error, {:register_tampered, seq}}
  defp outside(ok), do: ok

  defp fetch(seqs) do
    Enum.reduce_while(seqs, {:ok, []}, fn seq, {:ok, acc} ->
      case store().get(key(seq)) do
        {:ok, line, _tag} -> {:cont, {:ok, [{seq, line} | acc]}}
        {:error, :not_found} -> {:halt, {:error, {:register_incomplete, seq}}}
        error -> {:halt, error}
      end
    end)
    |> case do
      {:ok, lines} -> {:ok, Enum.reverse(lines)}
      error -> error
    end
  end

  defp same_environment(rows, beyond) do
    genesis =
      case {rows, beyond} do
        {[row | _], _} -> row.line
        {[], [{0, line, _} | _]} -> line
      end

    env = environment()

    if match?({:ok, %{"environment" => ^env}}, Ledger.verify(genesis)),
      do: :ok,
      else: {:error, {:register_foreign, key(0)}}
  end

  defp each(items, fun) do
    Enum.reduce_while(items, :ok, fn item, :ok ->
      case fun.(item) do
        :ok -> {:cont, :ok}
        error -> {:halt, error}
      end
    end)
  end

  # -- operating it

  @doc """
  Creates the register of an environment that never had one: the operator says so, nothing here
  deduces it. Refuses a bucket with anything in it, one that lets its entries be overwritten or
  deleted, and a database that already has a ledger.
  """
  def init do
    with :ok <- if(Ledger.configured?(), do: :ok, else: {:error, :register_unconfigured}),
         :ok <- if(Ledger.rows() == [], do: :ok, else: {:error, :erasures_recorded}),
         {:ok, head} <- head(),
         {:ok, listed} <- listed(),
         :ok <- if(head == nil and listed == %{}, do: :ok, else: {:error, :register_exists}),
         :ok <- protected(),
         do: store().put(key(0), Ledger.genesis_line(), if: :absent)
  end

  @doc """
  Proves with the credentials in use that new entries can be written and written ones can be neither
  replaced nor deleted.
  """
  def protected do
    canary = "canary\n"

    with :ok <- writable(store().put(@probe, "probe\n", [])),
         _created_or_there = store().put(@canary, canary, if: :absent),
         {:ok, ^canary, _tag} <- store().get(@canary),
         :ok <- forbidden(store().put(@canary, canary, [])),
         :ok <- forbidden(store().delete(@canary)) do
      :ok
    else
      {:ok, _other, _tag} -> {:error, {:register_foreign, @canary}}
      {:error, :not_found} -> {:error, :register_not_protected}
      error -> error
    end
  end

  defp writable({:error, :refused}), do: {:error, :register_read_only}
  defp writable(result), do: result

  defp forbidden({:error, :refused}), do: :ok
  defp forbidden(:ok), do: {:error, :register_not_protected}
  defp forbidden(error), do: error

  @doc "What a deploy asks before it stops the service: that the next release would open."
  def preflight do
    with :ok <- if(Ledger.configured?(), do: :ok, else: {:error, :register_unconfigured}),
         :ok <- protected() do
      case compare() do
        {:first_use, _line} -> :ok
        {:restore_needed, _lines} -> {:error, :restore_needed}
        result -> result
      end
    end
  end

  @doc """
  Lets a restored copy, already reconciled, back into service by writing a head of its own. `since`
  is from when the operator compared the cases kept outside with this database, and has to reach
  back to when this copy was last in use: what arrived after that is only there.
  """
  def reopen(%DateTime{} = since) do
    case compare() do
      :ok -> reopen(since, Continuity.went_back?())
      {:error, :restored_copy} -> reopen(since, &take_over/0)
      other -> other
    end
  end

  defp reopen(_since, false), do: :ok
  defp reopen(since, true), do: reopen(since, fn -> :ok end)

  defp reopen(since, step) do
    with :ok <- reaches(since, last_used()),
         :ok <- step.(),
         do: Continuity.forget()
  end

  defp take_over, do: with({:ok, head} <- head(), do: advance(head))

  defp reaches(since, used) do
    if DateTime.compare(since, used) == :gt,
      do: {:error, {:review_cases_since, DateTime.to_iso8601(used)}},
      else: :ok
  end

  defp last_used do
    case state() do
      %{beat_at: %DateTime{} = at} ->
        at

      _never ->
        [genesis | _] = Ledger.rows()
        {:ok, %{"at" => at}} = Ledger.verify(genesis.line)
        {:ok, at, _} = DateTime.from_iso8601(at)
        at
    end
  end

  @doc """
  Writes the whole ledger of this database in a new, empty bucket: to change it, or because the
  register was lost and the operator says that this database is the current one.
  """
  def rebuild do
    with :ok <- protected(),
         {:ok, nil} <- head(),
         {:ok, listed} <- listed(),
         rows when rows != [] <- Ledger.rows(),
         :ok <-
           if(map_size(listed) <= length(rows),
             do: equal(listed, rows),
             else: {:error, :register_exists}
           ),
         :ok <- each(rows, &publish/1) do
      Repo.delete_all(PrivacyRegisterState)
      advance(nil)
    else
      [] -> {:error, :nothing_recorded}
      {:ok, _head} -> {:error, :register_exists}
      error -> error
    end
  end

  # -- saying how it is

  @doc "Keeps what the last whole comparison found, for `status/0`."
  def note(problem) do
    Repo.update_all(PrivacyRegisterState, set: [problem: problem && to_string(problem)])
    :ok
  end

  @doc """
  `failing` when the register has not been reached for a quarter of an hour, a line waits for it
  that long, or the last whole comparison found something wrong; `off` where there is none.
  """
  def status do
    if Ledger.configured?() do
      state = state()
      waiting = if Ledger.migrated?(), do: pending(), else: []
      late? = Enum.any?(waiting, &(DateTime.diff(now(), &1.inserted_at) > @late))
      problem = state && state.problem
      healthy? = fresh?(state, @late) and not late? and problem == nil

      %{
        status: if(healthy?, do: "ok", else: "failing"),
        seen_at: state && state.beat_at,
        waiting: length(waiting),
        problem: problem
      }
    else
      %{status: "off", seen_at: nil, waiting: 0, problem: nil}
    end
  end

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)
end
