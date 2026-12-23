defmodule StabileoPrivacy.Ledger do
  @moduledoc """
  The record of erasures kept outside the database, so a restored backup can be cleaned even when
  the whole database went back to before the request. One signed JSON line per stage of each
  request: the reference, the account id's SHA-256, the stage, the outcome and the review
  decisions. No email, name or free text.

  `config :stabileo_privacy, :ledger, path: ..., key: ...` names the file and the HMAC key. The
  file has to live where database backups do not go, and be backed up on its own: that is
  infrastructure Stabileo cannot check from here.

  A line is appended after its transaction commits. A crash in between leaves the database ahead
  of the file, which `check/0` repairs by appending; the file ahead of the database means the
  database was restored, and nothing reopens until `StabileoPrivacy.Restore` reconciles it.
  """

  import Ecto.Query

  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{Account, PrivacyRequest}

  @stages ~w(separable final)

  def configured?, do: is_binary(path()) and is_binary(key())

  def exists?, do: configured?() and File.exists?(path())

  defp config, do: Application.get_env(:stabileo_privacy, :ledger, [])
  defp path, do: config()[:path]
  defp key, do: config()[:key]

  @doc "The entry for a request at the stage it reached, or nil when it has not erased anything yet."
  def entry_for(%PrivacyRequest{} = request) do
    stage =
      cond do
        request.status in ~w(executed closed) and request.executed_at -> "final"
        request.status == "needs_review" -> "separable"
        true -> nil
      end

    if stage && request.account_hash do
      %{
        "type" => "erasure",
        "reference" => request.reference,
        "account_hash" => request.account_hash,
        "stage" => stage,
        "outcome" => get_in(request.results, ["profile", "action"]) || "none",
        "decisions" => decisions(request.results),
        "reviews" => request.review_reasons,
        "received_at" => DateTime.to_iso8601(request.received_at),
        "at" => DateTime.to_iso8601(request.executed_at || request.updated_at)
      }
    end
  end

  defp decisions(%{"review" => review}) when is_map(review),
    do: Map.new(review, fn {code, decision} -> {code, decision["decision"]} end)

  defp decisions(_results), do: %{}

  @doc "Appends the request's entry unless the file already has it. `{:error, _}` leaves the database as it is."
  def record(%PrivacyRequest{} = request) do
    case {configured?(), entry_for(request)} do
      {false, _} -> {:error, :ledger_unconfigured}
      {true, nil} -> :ok
      {true, entry} -> append_new(entry)
    end
  end

  defp append_new(entry) do
    with {:ok, entries} <- read() do
      if Enum.any?(entries, &same?(&1, entry)), do: :ok, else: append(entry)
    end
  end

  defp same?(a, b), do: a["reference"] == b["reference"] and a["stage"] == b["stage"]

  defp append(entry) do
    line = sign(entry)

    with :ok <- File.mkdir_p(Path.dirname(path())),
         {:ok, file} <- :file.open(path(), [:append, :raw, :binary]),
         :ok <- :file.write(file, line),
         :ok <- :file.sync(file) do
      :file.close(file)
    else
      {:error, reason} -> {:error, {:ledger_unwritable, reason}}
    end
  end

  @doc """
  Writes the first line. Done once by the operator when the file's place is ready; a file that
  goes missing later is never recreated on its own, so its loss stops the service instead of
  hiding erasures. Dev and test may set `auto_init: true`.
  """
  def init do
    cond do
      not configured?() -> {:error, :ledger_unconfigured}
      File.exists?(path()) -> {:error, :ledger_exists}
      true -> append(%{"type" => "genesis", "at" => DateTime.to_iso8601(DateTime.utc_now())})
    end
  end

  @doc "Every entry after the first line, in file order."
  def read do
    cond do
      not configured?() -> {:error, :ledger_unconfigured}
      File.exists?(path()) -> path() |> File.read() |> parsed()
      config()[:auto_init] == true -> with(:ok <- init(), do: read())
      true -> {:error, :ledger_missing}
    end
  end

  defp parsed({:ok, content}), do: content |> parse() |> genesis()
  defp parsed({:error, reason}), do: {:error, {:ledger_unreadable, reason}}

  defp genesis({:ok, [%{"type" => "genesis"} | entries]}), do: {:ok, entries}
  defp genesis({:ok, _entries}), do: {:error, :ledger_without_genesis}
  defp genesis(error), do: error

  defp parse(content) do
    content
    |> String.split("\n", trim: true)
    |> Enum.with_index(1)
    |> Enum.reduce_while({:ok, []}, fn {line, n}, {:ok, acc} ->
      case verify(line) do
        {:ok, entry} -> {:cont, {:ok, [entry | acc]}}
        :error -> {:halt, {:error, {:ledger_tampered, n}}}
      end
    end)
    |> case do
      {:ok, entries} -> {:ok, Enum.reverse(entries)}
      error -> error
    end
  end

  @doc false
  def sign(entry) do
    json = Jason.encode!(entry)
    json <> "\t" <> mac(json) <> "\n"
  end

  defp verify(line) do
    with [json, given] <- String.split(line, "\t"),
         true <- Plug.Crypto.secure_compare(mac(json), given),
         {:ok, %{} = entry} <- Jason.decode(json) do
      {:ok, entry}
    else
      _ -> :error
    end
  end

  defp mac(json), do: :crypto.mac(:hmac, :sha256, key(), json) |> Base.encode16(case: :lower)

  @doc """
  Compares the file with the database.

  - `:ok`: they agree, after appending what the database had and the file did not.
  - `{:restore_needed, entries}`: the file has stages the database does not: a restored backup.
  - `{:error, reason}`: no key or path, a missing, unreadable or unwritable file, a first line
    that is not the genesis, or a line whose signature fails.
  """
  def check do
    with {:ok, entries} <- read() do
      db = recorded_stages()

      case Enum.reject(latest(entries), &applied?(&1, db)) do
        [] -> backfill(entries, db)
        pending -> {:restore_needed, pending}
      end
    end
  end

  defp backfill(entries, db) do
    known = MapSet.new(entries, &{&1["reference"], &1["stage"]})

    failed =
      db
      |> missing_in_file(known)
      |> Enum.map(&record/1)
      |> Enum.reject(&(&1 == :ok))

    case failed do
      [] -> :ok
      [{:error, first} | _] -> {:error, {:ledger_behind, length(failed), first}}
    end
  end

  defp recorded_stages do
    from(r in PrivacyRequest,
      where: r.kind == "erasure" and not is_nil(r.account_hash),
      where: r.status in ~w(needs_review executed closed)
    )
    |> Repo.all()
    |> Map.new(&{&1.reference, &1})
  end

  defp missing_in_file(db, known) do
    db
    |> Map.values()
    |> Enum.filter(fn request ->
      entry = entry_for(request)
      entry && not MapSet.member?(known, {entry["reference"], entry["stage"]})
    end)
  end

  @doc "The last stage of each reference, in the order the file first named them."
  def latest(entries) do
    entries
    |> Enum.filter(&(&1["type"] == "erasure" and &1["stage"] in @stages))
    |> Enum.reduce({[], %{}}, fn entry, {order, by_ref} ->
      ref = entry["reference"]
      order = if Map.has_key?(by_ref, ref), do: order, else: [ref | order]
      kept = by_ref[ref]
      by_ref = if kept && kept["stage"] == "final", do: by_ref, else: Map.put(by_ref, ref, entry)
      {order, by_ref}
    end)
    |> then(fn {order, by_ref} -> order |> Enum.reverse() |> Enum.map(&by_ref[&1]) end)
  end

  # Applied: the database has the request at that stage or later, and after a final stage no
  # account with that hash survives except a pseudonymized one.
  defp applied?(entry, db) do
    case {entry["stage"], db[entry["reference"]]} do
      {_stage, nil} ->
        false

      {"separable", _request} ->
        true

      {"final", request} ->
        request.status in ~w(executed closed) and not live_account?(entry["account_hash"])
    end
  end

  @doc false
  def live_account?(hash) do
    Repo.exists?(
      from(a in Account,
        where: fragment("encode(sha256(convert_to(?::text, 'UTF8')), 'hex')", a.id) == ^hash,
        where: not like(a.email, "erased-%@erased.invalid")
      )
    )
  end
end
