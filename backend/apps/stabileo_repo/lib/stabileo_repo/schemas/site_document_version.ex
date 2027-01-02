defmodule StabileoRepo.Schemas.SiteDocumentVersion do
  @moduledoc "One state of a document, with its text, its files or both. It is added and never edited."

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, SiteDocument, SiteFile, SiteParty}

  @type t :: %__MODULE__{}

  schema "site_document_versions" do
    field(:site_id, :binary_id)
    field(:position, :integer)
    field(:label, :string)
    field(:body, :string)
    field(:dated_on, :date)
    field(:is_current, :boolean, default: true)
    field(:replaced_at, :utc_datetime)

    belongs_to(:document, SiteDocument)
    belongs_to(:party, SiteParty)
    belongs_to(:account, Account)
    has_many(:files, SiteFile, foreign_key: :version_id)

    timestamps()
  end

  @required [:site_id, :document_id, :party_id, :account_id, :position]

  def create_changeset(version, attrs) do
    version
    |> cast(attrs, @required ++ [:label, :body, :dated_on])
    |> validate_required(@required)
    |> validate_length(:label, max: 30)
    |> validate_length(:body, max: 50_000)
    |> unique_constraint(:position, name: :site_document_versions_document_id_position_index)
    |> unique_constraint(:is_current, name: :site_document_versions_current_index)
    |> foreign_key_constraint(:document_id)
  end
end
