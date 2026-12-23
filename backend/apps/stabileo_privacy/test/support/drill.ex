defmodule StabileoPrivacy.Drill do
  @moduledoc "Whole databases outside the SQL sandbox, and a ledger of their own, for tests of restores and boots."

  alias StabileoRepo.Repo

  def config, do: Application.fetch_env!(:stabileo_privacy, :ledger)
  def path, do: config()[:path]
  def witness, do: config()[:witness]

  def put(changes),
    do: Application.put_env(:stabileo_privacy, :ledger, Keyword.merge(config(), changes))

  @doc "A migrated database, open as this process's repo, and a directory with room for a ledger."
  def start do
    suffix = System.unique_integer([:positive])
    dir = Path.join(System.tmp_dir!(), "privacy-drill-#{suffix}")
    for sub <- ~w(ledger witness), do: File.mkdir_p!(Path.join(dir, sub))
    previous = Application.get_env(:stabileo_privacy, :ledger)

    Application.put_env(:stabileo_privacy, :ledger,
      path: Path.join(dir, "ledger/erasures.log"),
      witness: Path.join(dir, "witness/head"),
      key: "drill-privacy-ledger-key-at-least-32-bytes"
    )

    {:ok, admin} = Postgrex.start_link(Keyword.put(connection(), :database, "postgres"))
    ctx = %{admin: admin, db: "privacy_drill_#{suffix}", dir: dir}

    ExUnit.Callbacks.on_exit(fn ->
      Application.put_env(:stabileo_privacy, :ledger, previous)
      {:ok, conn} = Postgrex.start_link(Keyword.put(connection(), :database, "postgres"))

      for db <- [ctx.db, ctx.db <> "_copy"],
          do: Postgrex.query!(conn, "DROP DATABASE IF EXISTS \"#{db}\" WITH (FORCE)", [])

      for sub <- ["ledger", "witness"], do: File.chmod(Path.join(dir, sub), 0o700)
      File.rm_rf!(dir)
    end)

    Postgrex.query!(admin, "CREATE DATABASE \"#{ctx.db}\"", [])
    open(ctx)
    Code.put_compiler_option(:ignore_module_conflict, true)

    Ecto.Migrator.run(Repo, Ecto.Migrator.migrations_path(Repo), :up,
      all: true,
      dynamic_repo: Repo.get_dynamic_repo(),
      log: false
    )

    Code.put_compiler_option(:ignore_module_conflict, false)
    ctx
  end

  @doc "Copies the database aside, as a backup."
  def backup(ctx), do: swap(ctx, ctx.db, ctx.db <> "_copy")

  @doc "Puts the copy in the database's place."
  def restore(ctx), do: swap(ctx, ctx.db <> "_copy", ctx.db)

  defp swap(ctx, from, to) do
    close()
    Postgrex.query!(ctx.admin, "DROP DATABASE IF EXISTS \"#{to}\" WITH (FORCE)", [])
    Postgrex.query!(ctx.admin, "CREATE DATABASE \"#{to}\" TEMPLATE \"#{from}\"", [])
    open(ctx)
  end

  def open(ctx) do
    {:ok, repo} =
      Repo.start_link(
        Keyword.merge(connection(),
          name: nil,
          database: ctx.db,
          pool: DBConnection.ConnectionPool,
          pool_size: 3
        )
      )

    Repo.put_dynamic_repo(repo)
    repo
  end

  def close do
    repo = Repo.get_dynamic_repo()
    Repo.put_dynamic_repo(Repo)
    if is_pid(repo), do: Supervisor.stop(repo)
  end

  defp connection do
    Repo.config()
    |> Keyword.take([:hostname, :port, :username, :password])
    |> Keyword.put(:pool_size, 1)
  end
end
