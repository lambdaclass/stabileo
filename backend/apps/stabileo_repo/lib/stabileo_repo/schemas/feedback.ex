defmodule StabileoRepo.Schemas.Feedback do
  @moduledoc """
  `model_link` is rendered as a link on the admin site: only links to Stabileo get in.

  An `ai_tokens` row is a request for Stabileo AI balance; an account has at most one that is not
  `done` (`feedback_one_open_ai_tokens_index`).
  """

  use StabileoRepo.Schema
  import Ecto.Changeset
  import Ecto.Query, only: [from: 2]

  alias StabileoRepo.Schemas.Account

  @type t :: %__MODULE__{}

  @kinds ~w(bug idea question other glossary ai_tokens)
  @statuses ~w(new read done)

  schema "feedback" do
    field(:kind, :string)
    field(:message, :string)
    field(:contact_email, :string)
    field(:page, :string)
    field(:app_version, :string)
    field(:user_agent, :string)
    field(:model_link, :string)
    field(:status, :string, default: "new")

    belongs_to(:account, Account)

    timestamps()
  end

  def kinds, do: @kinds
  def statuses, do: @statuses

  def open_ai_tokens(account_id) do
    from(f in __MODULE__,
      where: f.account_id == ^account_id and f.kind == "ai_tokens" and f.status != "done"
    )
  end

  def create_changeset(feedback, attrs) do
    feedback
    |> cast(attrs, [
      :account_id,
      :kind,
      :message,
      :contact_email,
      :page,
      :app_version,
      :user_agent,
      :model_link
    ])
    |> update_change(:message, &String.trim/1)
    |> update_change(:contact_email, &(&1 |> String.trim() |> String.downcase()))
    |> validate_required([:kind, :message])
    |> validate_inclusion(:kind, @kinds)
    |> validate_length(:message, min: 1, max: 4000)
    |> validate_format(:contact_email, ~r/^[^\s@]+@[^\s@]+$/,
      message: "must have @ sign and no spaces"
    )
    |> validate_length(:contact_email, max: 255)
    |> validate_length(:page, max: 255)
    |> validate_length(:app_version, max: 32)
    |> validate_length(:model_link, max: 8192)
    |> validate_length(:user_agent, max: 512)
    |> assoc_constraint(:account)
    |> open_ai_tokens_constraint()
  end

  def status_changeset(feedback, attrs) do
    feedback
    |> cast(attrs, [:status])
    |> validate_required([:status])
    |> validate_inclusion(:status, @statuses)
    |> open_ai_tokens_constraint()
  end

  defp open_ai_tokens_constraint(changeset) do
    unique_constraint(changeset, :account_id,
      name: :feedback_one_open_ai_tokens_index,
      message: "already has an open AI balance request"
    )
  end
end
