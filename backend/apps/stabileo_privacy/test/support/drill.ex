defmodule StabileoPrivacy.Drill do
  @moduledoc """
  Whole databases outside the SQL sandbox, with a register of their own in `MemoryStore`, for tests
  of restores and boots.
  """

  alias StabileoPrivacy.{Gate, MemoryStore, Register}
  alias StabileoRepo.Repo

  def config, do: Application.fetch_env!(:stabileo_privacy, :register)

  def put(changes),
    do: Application.put_env(:stabileo_privacy, :register, Keyword.merge(config(), changes))

  @doc "The machine starts again: what was in its memory is gone and it has another boot id."
  def reboot(ctx) do
    File.rm(config()[:continuity])
    File.write!(Path.join(ctx.dir, "boot_id"), Ecto.UUID.generate())
  end

  @doc "An empty register and a machine of its own, until the test ends."
  def configure(
        dir \\ Path.join(System.tmp_dir!(), "privacy-#{System.unique_integer([:positive])}")
      ) do
    File.mkdir_p!(dir)
    File.write!(Path.join(dir, "boot_id"), Ecto.UUID.generate())
    ExUnit.Callbacks.start_supervised!(MemoryStore)
    Application.put_env(:stabileo_privacy, :boot_id_path, Path.join(dir, "boot_id"))

    Application.put_env(:stabileo_privacy, :register,
      store: MemoryStore,
      environment: "test",
      continuity: Path.join(dir, "continuity"),
      key: "drill-privacy-register-key-of-32-bytes-min"
    )

    ExUnit.Callbacks.on_exit(fn ->
      Application.delete_env(:stabileo_privacy, :register)
      Application.delete_env(:stabileo_privacy, :boot_id_path)
      StabileoRepo.Hold.reset()
      File.rm_rf!(dir)
    end)
  end

  @doc "A register in use, as an environment has it after its first deploy."
  def register do
    :ok = Register.init()
    {:open, _log} = ExUnit.CaptureLog.with_log(fn -> Gate.run() end)
    :ok = Register.sync()
  end

  @doc "A migrated database, open as this process's repo, and an empty register."
  def start do
    suffix = System.unique_integer([:positive])
    dir = Path.join(System.tmp_dir!(), "privacy-drill-#{suffix}")
    configure(dir)
    {:ok, admin} = Postgrex.start_link(Keyword.put(connection(), :database, "postgres"))
    ctx = %{admin: admin, db: "privacy_drill_#{suffix}", dir: dir}

    ExUnit.Callbacks.on_exit(fn ->
      {:ok, conn} = Postgrex.start_link(Keyword.put(connection(), :database, "postgres"))

      for db <- [ctx.db, ctx.db <> "_copy"],
          do: Postgrex.query!(conn, "DROP DATABASE IF EXISTS \"#{db}\" WITH (FORCE)", [])
    end)

    Postgrex.query!(admin, "CREATE DATABASE \"#{ctx.db}\"", [])
    open(ctx)
    migrate()
    ctx
  end

  def migrate, do: run_migrations(:up, all: true)

  @doc "Takes the open database back to what the release before the privacy module left."
  def undo_migrations, do: run_migrations(:down, to: 20_261_222_150_453)

  defp run_migrations(direction, opts) do
    Code.put_compiler_option(:ignore_module_conflict, true)

    Ecto.Migrator.run(
      Repo,
      Ecto.Migrator.migrations_path(Repo),
      direction,
      opts ++ [dynamic_repo: Repo.get_dynamic_repo(), log: false]
    )

    Code.put_compiler_option(:ignore_module_conflict, false)
  end

  @doc "Copies the database aside, as a backup, some time before what comes next."
  def backup(ctx) do
    age_head()
    copy(ctx)
    :ok = Register.sync()
  end

  @doc "Copies the database aside and nothing more."
  def copy(ctx), do: swap(ctx, ctx.db, ctx.db <> "_copy")

  @doc "Makes the head old enough for the next `Register.sync/0` to move it."
  def age_head do
    at = DateTime.utc_now() |> DateTime.add(-600) |> DateTime.truncate(:second)
    Repo.update_all(StabileoRepo.Schemas.PrivacyRegisterState, set: [beat_at: at])
  end

  @doc "Puts the copy in the database's place, on the same machine."
  def restore(ctx), do: swap(ctx, ctx.db <> "_copy", ctx.db)

  @doc "Puts the copy in another machine, where nothing of this one's memory is left."
  def restore_elsewhere(ctx) do
    reboot(ctx)
    restore(ctx)
  end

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
