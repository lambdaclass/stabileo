defmodule StabileoPrivacy.Release do
  @moduledoc """
  Operator tasks, run with `bin/stabileo eval`. Each one starts the repo itself.

  - `reapply_erasures/0`: after restoring a backup and before reopening the service.
  - `neutralize_deleted_project_names/1`: projects deleted before names were cleared on delete;
    `dry_run: true` (the default) only counts.
  """

  import Ecto.Query

  alias StabileoPrivacy.Erasure
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.Project

  def reapply_erasures, do: with_repo(fn -> Erasure.reapply() end)

  def neutralize_deleted_project_names(opts \\ [dry_run: true]),
    do: with_repo(fn -> neutralize(opts) end)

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

  defp with_repo(fun) do
    Application.load(:stabileo_repo)
    {:ok, result, _} = Ecto.Migrator.with_repo(Repo, fn _repo -> fun.() end)
    result
  end
end
