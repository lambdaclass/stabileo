defmodule StabileoRepo.Schemas.SiteEvent do
  @moduledoc "Who did what on a site, in order. Rows are added and never edited."

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, Site, SiteParty}

  @type t :: %__MODULE__{}

  @actions ~w(
    site_opened site_changed party_added party_changed party_removed
    member_joined member_changed member_removed invitation_sent invitation_revoked
  )
  @document_actions ~w(
    document_added document_changed document_issued document_closed document_voided version_added
  )

  schema "site_events" do
    field(:position, :integer, read_after_writes: true)
    field(:action, :string)
    field(:subject_id, :binary_id)
    field(:details, :map, default: %{})

    belongs_to(:site, Site)
    belongs_to(:account, Account)
    belongs_to(:party, SiteParty)

    timestamps(updated_at: false)
  end

  def actions, do: @actions ++ @document_actions

  @doc "The ones whose `subject_id` is a document, which not everyone in the site may see."
  def document_actions, do: @document_actions

  def create_changeset(event, attrs) do
    event
    |> cast(attrs, [:site_id, :account_id, :party_id, :action, :subject_id, :details])
    |> validate_required([:site_id, :account_id, :party_id, :action])
    |> validate_inclusion(:action, actions())
    |> assoc_constraint(:site)
  end
end
