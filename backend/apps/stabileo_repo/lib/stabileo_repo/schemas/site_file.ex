defmodule StabileoRepo.Schemas.SiteFile do
  @moduledoc """
  An original as it was loaded. Its content is in the storage and is never written over.
  `stored_at` is empty while the storage has not confirmed it, `version_id` while no document has it.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, Site, SiteDocumentVersion, SiteParty}

  @type t :: %__MODULE__{}

  @formats ~w(pdf jpeg png webp heic dwg dxf ifc docx xlsx)

  schema "site_files" do
    field(:name, :string)
    field(:format, :string)
    field(:bytes, :integer)
    field(:sha256, :binary)
    field(:position, :integer)
    field(:stored_at, :utc_datetime)

    belongs_to(:site, Site)
    belongs_to(:version, SiteDocumentVersion)
    belongs_to(:party, SiteParty)
    belongs_to(:account, Account)

    timestamps()
  end

  def formats, do: @formats

  @required [:site_id, :party_id, :account_id, :name, :format, :bytes, :sha256]

  def create_changeset(file, attrs) do
    file
    |> cast(attrs, @required)
    |> validate_required(@required)
    |> validate_length(:name, max: 200)
    |> validate_inclusion(:format, @formats)
    |> validate_number(:bytes, greater_than: 0)
    |> assoc_constraint(:site)
  end

  def stored_changeset(file, at), do: change(file, stored_at: at)
end
