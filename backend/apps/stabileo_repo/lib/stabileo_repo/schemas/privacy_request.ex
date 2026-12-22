defmodule StabileoRepo.Schemas.PrivacyRequest do
  @moduledoc """
  A request about a person's data or contract. `account_id`, `status` and the stage times are
  set by `StabileoPrivacy`, never cast from a requester. `contact_email` and `notes` are purged
  after closure; nothing else here may identify the person.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, PrivacyRequestTask}

  @type t :: %__MODULE__{}

  @kinds ~w(erasure access objection cancellation withdrawal)
  @channels ~w(profile email admin form)
  @statuses ~w(received verified restricted needs_review executed closed rejected cancelled)
  @open ~w(received verified restricted needs_review executed)
  @methods ~w(google_reauth registered_mailbox registered_channel other)

  schema "privacy_requests" do
    field(:reference, :string)
    field(:kind, :string)
    field(:channel, :string)
    field(:status, :string, default: "received")
    field(:received_at, :utc_datetime)
    field(:due_at, :utc_datetime)
    field(:contact_email, :string)
    field(:locale, :string)
    field(:verification_method, :string)
    field(:verified_at, :utc_datetime)
    field(:restricted_at, :utc_datetime)
    field(:executed_at, :utc_datetime)
    field(:closed_at, :utc_datetime)
    field(:receipt_sent_at, :utc_datetime)
    field(:review_reasons, {:array, :string}, default: [])
    field(:review_due_at, :utc_datetime)
    field(:results, :map, default: %{})
    field(:notes, :string)
    field(:closing_reason, :string)
    field(:identifiers_purged_at, :utc_datetime)

    belongs_to(:account, Account)
    belongs_to(:assignee, Account)
    has_many(:tasks, PrivacyRequestTask, foreign_key: :request_id)

    timestamps()
  end

  def kinds, do: @kinds
  def channels, do: @channels
  def statuses, do: @statuses
  def open_statuses, do: @open
  def methods, do: @methods

  @doc "`reference`, `kind`, `channel` and `received_at` are required; the rest is optional."
  def create_changeset(request, attrs) do
    request
    |> cast(attrs, [
      :reference,
      :kind,
      :channel,
      :received_at,
      :due_at,
      :contact_email,
      :locale,
      :notes
    ])
    |> update_change(:contact_email, &normalize_email/1)
    |> validate_required([:reference, :kind, :channel, :received_at])
    |> validate_inclusion(:kind, @kinds)
    |> validate_inclusion(:channel, @channels)
    |> validate_format(:reference, ~r/\A[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}\z/)
    |> validate_contact_email()
    |> validate_length(:locale, max: 8)
    |> validate_length(:notes, max: 4000)
    |> unique_constraint(:reference)
    |> unique_constraint(:account_id, name: :privacy_requests_one_open_erasure_index)
    |> assoc_constraint(:account)
  end

  def admin_changeset(request, attrs) do
    request
    |> cast(attrs, [:due_at, :notes, :receipt_sent_at, :assignee_id, :contact_email])
    |> update_change(:contact_email, &normalize_email/1)
    |> validate_contact_email()
    |> validate_length(:notes, max: 4000)
    |> assoc_constraint(:assignee)
  end

  def normalize_email(email) when is_binary(email),
    do: email |> String.trim() |> String.downcase()

  def normalize_email(email), do: email

  defp validate_contact_email(changeset) do
    changeset
    |> validate_format(:contact_email, ~r/\A[^\s@]+@[^\s@]+\.[^\s@]+\z/,
      message: "must be an email address"
    )
    |> validate_length(:contact_email, max: 255)
  end
end
