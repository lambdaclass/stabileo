defmodule StabileoRepo.Schemas.SiteDocumentShare do
  @moduledoc "A party that sees a document besides the ones it comes from and goes to."

  use Ecto.Schema

  alias StabileoRepo.Schemas.{SiteDocument, SiteParty}

  @type t :: %__MODULE__{}

  @primary_key false
  @foreign_key_type :binary_id

  schema "site_document_shares" do
    field(:site_id, :binary_id)
    belongs_to(:document, SiteDocument, primary_key: true)
    belongs_to(:party, SiteParty, primary_key: true)
  end
end
