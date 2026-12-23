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
  @answer_channels ~w(email profile form post other)
  @closing_codes ~w(done no_account unverified duplicate withdrawn_by_requester out_of_scope other)

  schema "privacy_requests" do
    field(:reference, :string)
    field(:kind, :string)
    field(:channel, :string)
    field(:status, :string, default: "received")
    field(:received_at, :utc_datetime)
    field(:due_at, :utc_datetime)
    field(:ack_due_at, :utc_datetime)
    field(:account_hash, :string)
    field(:contact_email, :string)
    field(:subject_email, :string)
    field(:locale, :string)
    field(:verification_method, :string)
    field(:verified_at, :utc_datetime)
    field(:verification, :map, default: %{})
    field(:restricted_at, :utc_datetime)
    field(:executed_at, :utc_datetime)
    field(:closed_at, :utc_datetime)
    field(:receipt_sent_at, :utc_datetime)
    field(:receipt_channel, :string)
    field(:answered_at, :utc_datetime)
    field(:answer_channel, :string)
    field(:review_reasons, {:array, :string}, default: [])
    field(:review_due_at, :utc_datetime)
    field(:results, :map, default: %{})
    field(:notes, :string)
    field(:closing_code, :string)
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
  def answer_channels, do: @answer_channels
  def closing_codes, do: @closing_codes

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
      :subject_email,
      :locale,
      :notes
    ])
    |> update_change(:contact_email, &normalize_email/1)
    |> update_change(:subject_email, &normalize_email/1)
    |> validate_required([:reference, :kind, :channel, :received_at])
    |> validate_inclusion(:kind, @kinds)
    |> validate_inclusion(:channel, @channels)
    |> validate_format(:reference, ~r/\A[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}\z/)
    |> validate_contact_email()
    |> validate_length(:locale, max: 8)
    |> validate_length(:notes, max: 4000)
    |> validate_past(:received_at)
    |> validate_due()
    |> unique_constraint(:reference)
    |> unique_constraint(:account_id, name: :privacy_requests_one_open_erasure_index)
    |> assoc_constraint(:account)
  end

  @doc """
  What an admin may edit while the request is open. After closure only the assignee; after the
  identifiers are purged, nothing that could carry them again.
  """
  def admin_changeset(%__MODULE__{} = request, attrs) do
    fields =
      cond do
        request.identifiers_purged_at -> [:assignee_id]
        request.status in @open -> [:due_at, :notes, :assignee_id, :contact_email]
        true -> [:assignee_id]
      end

    request
    |> cast(attrs, fields)
    |> update_change(:contact_email, &normalize_email/1)
    |> validate_contact_email()
    |> validate_length(:notes, max: 4000)
    |> validate_due()
    |> assoc_constraint(:assignee)
  end

  @doc """
  The acknowledgement, the final answer, or one message that was both, sent outside Stabileo:
  when, and through which channel.
  """
  def delivery_changeset(request, :both, %DateTime{} = at, channel) do
    request
    |> delivered(:receipt_sent_at, :receipt_channel, at, channel)
    |> delivered(:answered_at, :answer_channel, at, channel)
  end

  def delivery_changeset(request, :receipt, %DateTime{} = at, channel),
    do: delivered(request, :receipt_sent_at, :receipt_channel, at, channel)

  def delivery_changeset(request, :answer, %DateTime{} = at, channel),
    do: delivered(request, :answered_at, :answer_channel, at, channel)

  defp delivered(request, at_field, channel_field, at, channel) do
    request
    |> change([{at_field, DateTime.truncate(at, :second)}, {channel_field, channel}])
    |> validate_required([at_field, channel_field])
    |> validate_inclusion(channel_field, @answer_channels)
    |> validate_past(at_field)
    |> validate_not_before_reception(at_field)
  end

  defp validate_past(changeset, field) do
    validate_change(changeset, field, fn _, at ->
      if DateTime.compare(at, DateTime.utc_now()) == :gt,
        do: [{field, "can't be in the future"}],
        else: []
    end)
  end

  # Mail clients show minutes, so the same minute as the reception counts as after it.
  defp validate_not_before_reception(%{data: %{received_at: received_at}} = changeset, field) do
    validate_change(changeset, field, fn _, at ->
      if DateTime.compare(at, %{received_at | second: 0}) == :lt,
        do: [{field, "can't be before the request was received"}],
        else: []
    end)
  end

  defp validate_due(changeset) do
    received_at = get_field(changeset, :received_at)

    validate_change(changeset, :due_at, fn _, due_at ->
      if received_at && DateTime.compare(due_at, received_at) == :lt,
        do: [due_at: "can't be before the request was received"],
        else: []
    end)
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
