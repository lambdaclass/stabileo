defmodule StabileoPrivacy.Release do
  @moduledoc """
  Operator tasks, run with `bin/stabileo eval` while the service is stopped. Each one starts only
  the repo: no endpoint, no Oban.

  - `init_ledger/0`: once, when the ledger's place outside the database backups is ready.
  - `check_ledger/0`: whether the ledger and the database agree.
  - `reconcile_after_restore/0`: after restoring a backup and before reopening the service.
  - `neutralize_deleted_project_names/1` and `neutralize_research_download_audit/1`: data kept
    from before names were cleared on delete; `dry_run: true` (the default) only counts.
  """

  import Ecto.Query

  alias StabileoPrivacy.{Ledger, ManualImport, Restore}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{AdminAction, Project}

  def init_ledger, do: Ledger.init()

  @doc "`init_ledger/0` only where no erasure was ever recorded; what deploys call."
  def init_ledger_if_fresh do
    case with_repo(&init_if_fresh/0) do
      {:error, reason} -> raise "privacy ledger: #{inspect(reason)}; see docs/privacy/restore.md"
      result -> result
    end
  end

  @doc false
  def init_if_fresh do
    erased? =
      Repo.exists?(
        from(r in StabileoRepo.Schemas.PrivacyRequest,
          where: not is_nil(r.account_hash) and not is_nil(r.executed_at)
        )
      )

    cond do
      not Ledger.configured?() -> {:error, :ledger_unconfigured}
      Ledger.exists?() -> :exists
      erased? -> {:error, :ledger_missing}
      true -> Ledger.init()
    end
  end

  def check_ledger, do: with_repo(&Ledger.check/0)

  @doc """
  What deploys run, outside the service's sandbox, before starting it: appends to the ledger the
  stages the database has and the file lacks. Raises when the ledger shows a restored database or
  was tampered with, so the service is not started on it.
  """
  def sync_ledger do
    case with_repo(&Ledger.check/0) do
      :ok -> :ok
      {:error, :ledger_unconfigured} -> :ok
      other -> raise "privacy ledger: #{inspect(other)}; see docs/privacy/restore.md"
    end
  end

  @doc """
  Records an erasure made with `scripts/privacy/manual-erasure.sql` before this release, from the
  row its transaction left in `admin_actions`: without that row nothing was committed and nothing
  is imported. `account_hash` is the one in the printed receipt and has to agree with the row.
  Calling it again after a failure finishes what was missing.
  """
  def import_manual_erasure(reference, account_hash),
    do: with_repo(fn -> ManualImport.run(reference, account_hash) end)

  def reconcile_after_restore, do: with_repo(&Restore.reconcile/0)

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
