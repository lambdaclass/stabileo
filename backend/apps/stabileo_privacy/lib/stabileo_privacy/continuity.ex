defmodule StabileoPrivacy.Continuity do
  @moduledoc """
  What lets a node open while the register is down: a signed note in memory of the machine (`/run`),
  written by the last node that was open, with the point the database had reached and the lines not
  published yet. It proves an ordinary restart: a machine that rebooted has lost it, one restored
  from an image has another boot id or none of it, and a database behind the note is an old copy.

  `config :stabileo_privacy, :register`: `continuity` is the file, and without it a node only opens
  with the register.
  """

  require Logger

  alias StabileoPrivacy.{Ledger, Register}

  @boot_id "/proc/sys/kernel/random/boot_id"

  @doc "Writes the note. A note ahead of the database means it went back while the node was open."
  def save do
    if path() == nil or boot() == nil,
      do: :ok,
      else: save(read(), Ledger.rows(), Register.state())
  end

  defp save(:none, rows, state), do: write(rows, state)

  defp save({:ok, note}, rows, state) do
    if behind?(note, rows, state), do: {:error, :restored_copy}, else: write(rows, state)
  end

  @doc "Whether the database is where the last open node of this very boot left it, or further."
  def ordinary_restart? do
    case read() do
      {:ok, note} -> not behind?(note, Ledger.rows(), Register.state())
      :none -> false
    end
  end

  @doc "Whether the last open node of this very boot left the database further than it is now."
  def went_back? do
    case read() do
      {:ok, note} -> behind?(note, Ledger.rows(), Register.state())
      :none -> false
    end
  end

  @doc "Drops the note of the state a restored copy replaced, once that copy is back in service."
  def forget do
    if path(), do: File.rm(path())
    :ok
  end

  @doc "The unpublished lines the note keeps after number `seq`."
  def lines_after(seq) do
    case read() do
      {:ok, note} -> for [n, line] <- note["unpublished"], n > seq, do: {n, line}
      :none -> []
    end
  end

  defp behind?(note, rows, state) do
    row = Enum.find(rows, &(&1.seq == note["seq"]))
    row == nil or Ledger.mac_of(row.line) != note["mac"] or beats(state) < note["beats"]
  end

  defp write([], _state), do: :ok

  defp write(rows, state) do
    last = List.last(rows)

    line =
      Ledger.sign(%{
        "type" => "continuity",
        "boot" => boot(),
        "seq" => last.seq,
        "mac" => Ledger.mac_of(last.line),
        "beats" => beats(state),
        "unpublished" => for(row <- rows, row.published_at == nil, do: [row.seq, row.line])
      })

    next = "#{path()}.#{System.unique_integer([:positive])}"

    with :ok <- File.write(next, line),
         :ok <- File.chmod(next, 0o600),
         :ok <- File.rename(next, path()) do
      :ok
    else
      {:error, reason} ->
        File.rm(next)

        Logger.error(
          "privacy register: #{path()} cannot be written (#{reason}); the next restart needs the register"
        )

        :ok
    end
  end

  defp read do
    boot = boot()

    with path when is_binary(path) <- path(),
         {:ok, line} <- File.read(path),
         {:ok, %{"type" => "continuity", "boot" => ^boot} = note} when boot != nil <-
           Ledger.verify(line) do
      {:ok, note}
    else
      _ -> :none
    end
  end

  defp beats(state), do: if(state, do: state.beats, else: 0)

  defp path, do: Ledger.config()[:continuity]

  defp boot do
    case File.read(Application.get_env(:stabileo_privacy, :boot_id_path, @boot_id)) do
      {:ok, id} -> String.trim(id)
      _ -> nil
    end
  end
end
