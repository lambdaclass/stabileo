defmodule StabileoRepo.Schemas.Site do
  @moduledoc """
  A construction site: what its papers, its parties and its people hang from. `project_id` is the
  calculated model, when there is one. `account_id` opened it, and is the only one who can delete it.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, Project, SiteMember, SiteParty}

  @type t :: %__MODULE__{}

  @editable [:name, :address, :country, :project_id]

  schema "sites" do
    field(:name, :string)
    field(:address, :string)
    field(:country, :string)
    field(:revision, :integer, default: 1)
    field(:is_active, :boolean, default: true)

    belongs_to(:account, Account)
    belongs_to(:project, Project)
    has_many(:parties, SiteParty)
    has_many(:members, SiteMember)

    timestamps()
  end

  def create_changeset(site, attrs) do
    site
    |> cast(attrs, [:account_id | @editable])
    |> validate_required([:account_id, :name])
    |> validate_common()
    |> assoc_constraint(:account)
  end

  @doc "Fails with `revision: \"is stale\"` on `Repo.update(stale_error_field: :revision)` when another save came first."
  def update_changeset(site, attrs) do
    site
    |> cast(attrs, @editable)
    |> validate_required([:name])
    |> validate_common()
    |> optimistic_lock(:revision)
  end

  def close_changeset(site), do: change(site, is_active: false)

  defp validate_common(changeset) do
    changeset
    |> update_change(:name, &trim/1)
    |> update_change(:country, &upcase/1)
    |> validate_length(:name, min: 1, max: 200)
    |> validate_length(:address, max: 300)
    |> validate_format(:country, ~r/\A[A-Z]{2}\z/)
    |> assoc_constraint(:project)
  end

  defp trim(value) when is_binary(value), do: String.trim(value)
  defp trim(value), do: value

  defp upcase(value) when is_binary(value), do: String.upcase(value)
  defp upcase(value), do: value
end
