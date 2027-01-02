defmodule StabileoRepo.Schemas.SiteDocument do
  @moduledoc """
  A paper of a site: a drawing, an order, a delivery note. `party_id` is the party that loaded it,
  which may not be the one it comes from. What it says and its files are in its versions.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, Site, SiteDocumentShare, SiteDocumentVersion, SiteParty}

  @type t :: %__MODULE__{}

  @kinds ~w(
    drawing specification service_order order_note answer delivery_note test_report
    minutes daily_report photo other
  )
  @binding ~w(service_order order_note answer)
  @states ~w(draft issued closed void)

  schema "site_documents" do
    field(:kind, :string)
    field(:number, :string)
    field(:title, :string)
    field(:state, :string, default: "draft")
    field(:due_on, :date)
    field(:issued_at, :utc_datetime)
    field(:revision, :integer, default: 1)

    belongs_to(:site, Site)
    belongs_to(:party, SiteParty)
    belongs_to(:from_party, SiteParty)
    belongs_to(:to_party, SiteParty)
    belongs_to(:account, Account)
    belongs_to(:answers, __MODULE__)
    has_many(:shares, SiteDocumentShare, foreign_key: :document_id)
    has_many(:versions, SiteDocumentVersion, foreign_key: :document_id)

    has_one(:current, SiteDocumentVersion, foreign_key: :document_id, where: [is_current: true])

    timestamps()
  end

  def kinds, do: @kinds
  def states, do: @states

  @doc "Orders, order notes and answers commit who sends them: once issued they do not change."
  def binding?(kind), do: kind in @binding

  @required [:site_id, :party_id, :from_party_id, :account_id, :kind, :title]

  def create_changeset(document, attrs) do
    document
    |> cast(attrs, @required ++ [:to_party_id, :answers_id, :number, :due_on])
    |> validate_required(@required)
    |> validate_inclusion(:kind, @kinds)
    |> validate_common()
  end

  @doc "`editable` is what the state of the document leaves open."
  def update_changeset(document, attrs, editable) do
    document
    |> cast(attrs, editable)
    |> validate_required([:title])
    |> validate_common()
    |> optimistic_lock(:revision)
  end

  def state_changeset(document, state, changes \\ []) do
    document
    |> change([state: state] ++ changes)
    |> validate_inclusion(:state, @states)
    |> validate_common()
    |> optimistic_lock(:revision)
  end

  defp validate_common(changeset) do
    changeset
    |> update_change(:title, &trim/1)
    |> update_change(:number, &trim/1)
    |> validate_length(:title, min: 1, max: 300)
    |> validate_length(:number, max: 60)
    |> unique_constraint(:number, name: :site_documents_number_index)
    |> foreign_key_constraint(:to_party_id)
    |> foreign_key_constraint(:from_party_id)
    |> foreign_key_constraint(:answers_id)
  end

  defp trim(value) when is_binary(value), do: String.trim(value)
  defp trim(value), do: value
end
