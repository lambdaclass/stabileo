defmodule StabileoBilling.RealDb do
  @moduledoc """
  Concurrency against PostgreSQL as production sees it. The sandbox shares one connection among a
  test's processes, so a row lock never blocks there and a race proves nothing. Here every worker
  checks out its own connection outside the sandbox and commits for real.

  `guard!/0` refuses to start unless the database is a test database and holds no committed rows
  beyond migrations and settings; `reset!/0` truncates every other table and restores the
  settings row, which leaves the database exactly as it was found. `race/2` releases its workers
  together from a barrier, each on its own connection, and gives up after a bounded time.
  `contend/3` proves a lock: the holder takes it and waits, the contender is started, and the
  test continues only once PostgreSQL reports the contender's backend waiting on a lock.
  """

  import ExUnit.Assertions

  alias Ecto.Adapters.SQL.Sandbox
  alias StabileoRepo.Repo

  @kept ~w(schema_migrations system_settings)

  def run(fun), do: Sandbox.unboxed_run(Repo, fun)

  def guard! do
    run(fn ->
      %{rows: [[name]]} = Repo.query!("SELECT current_database()")
      assert String.starts_with?(name, "stabileo_test"), "not a test database: #{name}"
      dirty = Enum.filter(tables(), &(count(&1) > 0))
      assert dirty == [], "committed rows already in #{inspect(dirty)}; refusing to run"
      %{rows: rows, columns: columns} = Repo.query!("SELECT * FROM system_settings")
      Process.put({__MODULE__, :settings}, {columns, rows})
      name
    end)
  end

  def reset!(settings) do
    run(fn ->
      %{rows: [[name]]} = Repo.query!("SELECT current_database()")
      true = String.starts_with?(name, "stabileo_test")
      Repo.query!("TRUNCATE " <> Enum.map_join(tables(), ", ", &"\"#{&1}\"") <> " CASCADE")
      restore_settings(settings)
    end)
  end

  def settings, do: Process.get({__MODULE__, :settings})

  defp restore_settings({columns, rows}) do
    Repo.query!("DELETE FROM system_settings")
    cols = Enum.map_join(columns, ", ", &"\"#{&1}\"")

    for row <- rows do
      params = Enum.map_join(1..length(columns), ", ", &"$#{&1}")
      Repo.query!("INSERT INTO system_settings (#{cols}) VALUES (#{params})", row)
    end
  end

  defp tables do
    %{rows: rows} =
      Repo.query!(
        "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT (tablename = ANY($1))",
        [@kept]
      )

    List.flatten(rows)
  end

  defp count(table) do
    %{rows: [[n]]} = Repo.query!("SELECT count(*) FROM \"#{table}\"")
    n
  end

  @doc "Runs each function on its own connection, all released together; results in order."
  def race(funs, timeout \\ 15_000) do
    parent = self()

    tasks = Enum.map(funs, fn fun -> start(fn -> lined_up(parent, fun, timeout) end) end)

    pids =
      for _ <- tasks do
        assert_receive {:ready, pid}, timeout
        pid
      end

    Enum.each(pids, &send(&1, :go))
    Task.await_many(tasks, timeout)
  end

  @doc """
  `holder` runs inside a transaction and takes a lock; `contender` is started on another
  connection once it has. Answers `{blocked?, holder_result, contender_result}` where `blocked?`
  says whether PostgreSQL saw the contender wait on a lock before the holder committed.
  """
  def contend(holder, contender, timeout \\ 10_000) do
    parent = self()

    holding = Task.async(fn -> run(fn -> held(parent, holder, timeout) end) end)
    assert_receive :held, timeout

    contending =
      Task.async(fn ->
        run(fn ->
          send(parent, {:backend, backend_pid()})
          contender.()
        end)
      end)

    assert_receive {:backend, backend}, timeout
    blocked? = run(fn -> wait_for_lock(backend, System.monotonic_time(:millisecond) + 2_000) end)
    send(holding.pid, :release)
    {blocked?, Task.await(holding, timeout), Task.await(contending, timeout)}
  end

  defp start(fun), do: Task.async(fn -> run(fun) end)

  defp lined_up(parent, fun, timeout) do
    send(parent, {:ready, self()})
    if released?(:go, timeout), do: fun.(), else: :barrier_timeout
  end

  defp held(parent, holder, timeout) do
    {:ok, result} =
      Repo.transaction(fn ->
        value = holder.()
        send(parent, :held)
        if released?(:release, timeout), do: value, else: :release_timeout
      end)

    result
  end

  defp released?(message, timeout) do
    receive do
      ^message -> true
    after
      timeout -> false
    end
  end

  defp backend_pid do
    %{rows: [[pid]]} = Repo.query!("SELECT pg_backend_pid()")
    pid
  end

  defp wait_for_lock(backend, deadline) do
    %{rows: rows} =
      Repo.query!("SELECT wait_event_type, state FROM pg_stat_activity WHERE pid = $1", [backend])

    cond do
      match?([["Lock", _]], rows) ->
        true

      System.monotonic_time(:millisecond) > deadline ->
        false

      true ->
        receive do
        after
          5 -> wait_for_lock(backend, deadline)
        end
    end
  end
end
