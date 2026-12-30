defmodule StabileoPrivacy.Release do
  @moduledoc """
  Operator tasks, run with `bin/stabileo eval`. Each one starts only the repo: no endpoint, no
  Oban.

  - `init_register/1`: once in the life of an environment, by an operator, never by a deploy.
  - `preflight/0`: what a deploy runs before stopping the live service.
  - `plan_restore/0` and `reconcile_after_restore/0`: after restoring a backup. They only read the
    register, so credentials that cannot write it are enough.
  - `reopen_after_restore/1`: lets a reconciled copy back into service; it needs to write.
  - `rebuild_register/1`: writes the whole ledger in a new bucket.
  - `assert_rollback_safe/0`: what a rollback to a release without this module runs first.
  - `self_service/1`: whether people can erase their account from the profile.
  - `import_manual_erasure/2`: an erasure made by hand before this release.
  - `neutralize_deleted_project_names/1` and `neutralize_research_download_audit/1`: data kept
    from before names were cleared on delete; `dry_run: true` (the default) only counts.
  """

  import Ecto.Query

  alias StabileoPrivacy.{Ledger, ManualImport, Register, Restore}
  alias StabileoRepo.{Features, Repo}
  alias StabileoRepo.Schemas.{Account, AdminAction, ErasedAccount, PrivacyRequest, Project}

  @doc """
  Creates the register of an environment that never had one. The operator says so with
  `first_use: true`; nothing here deduces it, because a restored copy can look the same.
  """
  def init_register(opts \\ []) do
    if opts[:first_use] == true,
      do: with_repo(&Register.init/0) |> done!(),
      else: done!({:error, :say_first_use})
  end

  def preflight, do: with_repo(&Register.preflight/0) |> done!()

  def plan_restore, do: with_repo(&Restore.plan/0) |> done!()
  def reconcile_after_restore, do: with_repo(&Restore.reconcile/0) |> done!()

  @doc """
  `cases_reviewed_since:` is an ISO 8601 time: from then on, the operator compared the cases kept
  outside Stabileo with this database and registered again the ones it lacks. A time later than the
  last use of this copy is refused, with the one it has to reach.
  """
  def reopen_after_restore(cases_reviewed_since: since) do
    {:ok, since, _} = DateTime.from_iso8601(since)
    with_repo(fn -> Register.reopen(since) end) |> done!()
  end

  @doc """
  For a new bucket, or one whose register was lost. `current_database: true` is the operator saying
  that this database is the latest state there is: whatever a lost register knew beyond it is gone.
  """
  def rebuild_register(opts \\ []) do
    if opts[:current_database] == true,
      do: with_repo(&Register.rebuild/0) |> done!(),
      else: done!({:error, :say_current_database})
  end

  def self_service(enabled) when is_boolean(enabled),
    do: with_repo(fn -> Features.set_privacy_self_service(enabled) end)

  defp done!({:error, reason}),
    do: raise("privacy register: #{inspect(reason)}; see docs/privacy/restore.md")

  defp done!(result), do: IO.puts("privacy register: #{inspect(result)}")

  @doc """
  Raises unless nothing depends on this release yet: a release from before it ignores
  restrictions, sends conversions of restricted accounts and does not know the requests.
  """
  def assert_rollback_safe do
    case with_repo(&in_use/0) do
      [] -> :ok
      found -> raise "rollback refused: #{Enum.join(found, ", ")}; see docs/privacy/restore.md"
    end
  end

  @doc false
  def in_use do
    recorded = if length(Ledger.rows()) > 1, do: ["the ledger has erasures"], else: []

    recorded ++
      for {what, query} <- [
            {"privacy requests exist", PrivacyRequest},
            {"accounts are restricted", from(a in Account, where: not is_nil(a.restricted_at))},
            {"erased accounts are remembered", ErasedAccount}
          ],
          Repo.exists?(query),
          do: what
  end

  @doc """
  Records an erasure made with `scripts/privacy/manual-erasure.sql` before this release, from the
  row its transaction left in `admin_actions`: without that row nothing was committed and nothing
  is imported. `account_hash` is the one in the printed receipt and has to agree with the row.
  Calling it again after a failure finishes what was missing.
  """
  def import_manual_erasure(reference, account_hash),
    do: with_repo(fn -> ManualImport.run(reference, account_hash) end)

  def neutralize_deleted_project_names(opts \\ [dry_run: true]),
    do: with_repo(fn -> neutralize(opts) end)

  def neutralize_research_download_audit(opts \\ [dry_run: true]),
    do: with_repo(fn -> neutralize_downloads(opts) end)

  @doc false
  def neutralize(opts) do
    query = from(p in Project, where: not p.is_active and p.name != ^Project.deleted_name())

    if Keyword.get(opts, :dry_run, true) do
      %{would_update: Repo.aggregate(query, :count)}
    else
      {count, _} =
        Repo.update_all(query,
          set: [
            name: Project.deleted_name(),
            app_version: nil,
            node_count: nil,
            element_count: nil
          ]
        )

      %{updated: count}
    end
  end

  @doc false
  def neutralize_downloads(opts) do
    query =
      from(a in AdminAction,
        where: a.action == "project.research_download" and a.details != ^%{}
      )

    if Keyword.get(opts, :dry_run, true) do
      %{would_update: Repo.aggregate(query, :count)}
    else
      {count, _} = Repo.update_all(query, set: [details: %{}])
      %{updated: count}
    end
  end

  defp with_repo(fun) do
    Application.load(:stabileo_repo)
    {:ok, result, _} = Ecto.Migrator.with_repo(Repo, fn _repo -> fun.() end)
    result
  end
end
