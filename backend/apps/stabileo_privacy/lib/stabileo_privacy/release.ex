defmodule StabileoPrivacy.Release do
  @moduledoc """
  Operator tasks, run with `bin/stabileo eval` while the service is stopped. Each one starts only
  the repo: no endpoint, no Oban.

  - `init_ledger/1`: once in the life of an environment, by an operator, never by a deploy.
  - `preflight_ledger/0`: what deploys run before stopping the live service; only reads files.
  - `check_ledger/0`: whether the ledger and the database agree.
  - `reconcile_after_restore/0`: after restoring a backup and before reopening the service.
  - `verify_external_head/1`: when the node is held on `external_check_needed`.
  - `assert_rollback_safe/0`: what a rollback to a release without this module runs first.
  - `resign_ledger/0`: after changing the key, to retire the previous one.
  - `import_manual_erasure/2`: an erasure made by hand before this release.
  - `neutralize_deleted_project_names/1` and `neutralize_research_download_audit/1`: data kept
    from before names were cleared on delete; `dry_run: true` (the default) only counts.
  """

  import Ecto.Query

  alias StabileoPrivacy.{Ledger, ManualImport, Restore}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{Account, AdminAction, ErasedAccount, PrivacyRequest, Project}

  @doc """
  Creates the ledger and its witness for an environment that never had one. The operator says so
  with `first_use: true`; nothing here deduces it, because a restored copy can look the same.
  `accept_loss: true` instead, only after every copy of the ledger is known to be lost: keeps what
  is left of it aside and starts another from what the database still knows.
  """
  def init_ledger(opts \\ []) do
    result =
      if opts[:first_use] == true or opts[:accept_loss] == true,
        do: with_repo(fn -> Ledger.init(Keyword.take(opts, [:accept_loss])) end),
        else: {:error, :say_first_use}

    with {:error, reason} <- result, do: raise("privacy ledger: #{inspect(reason)}")
  end

  @doc "Raises unless the files are there, intact, current and writable. Changes nothing and needs no database."
  def preflight_ledger do
    with {:error, reason} <- Ledger.preflight(),
         do: raise("privacy ledger: #{inspect(reason)}; see docs/privacy/restore.md")
  end

  def check_ledger, do: with_repo(&Ledger.check/0)

  @doc "Compares the ledger with the head of the newest copy kept outside the machine (`docs/privacy/restore.md`)."
  def verify_external_head(head) do
    with {:error, reason} <- with_repo(fn -> Ledger.verify_external(head) end),
         do: raise("privacy ledger: #{inspect(reason)}; see docs/privacy/restore.md")
  end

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
    recorded = if match?({:ok, [_ | _]}, Ledger.read()), do: ["the ledger has erasures"], else: []

    recorded ++
      for {what, query} <- [
            {"privacy requests exist", PrivacyRequest},
            {"accounts are restricted", from(a in Account, where: not is_nil(a.restricted_at))},
            {"erased accounts are remembered", ErasedAccount}
          ],
          Repo.exists?(query),
          do: what
  end

  def resign_ledger, do: with_repo(&Ledger.resign/0)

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
