defmodule StabileoRepo.Schemas.BillingIssue do
  @moduledoc "Something reconciliation found that staff must look at. At most one open per kind and provider id."

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.Account

  @type t :: %__MODULE__{}

  @kinds ~w(amount_mismatch currency_mismatch unknown_price owner_mismatch unknown_customer missing_local state_mismatch event_failed unmatched_event version_conflict chargeback chargeback_reversed refund_unrecovered duplicate_subscription unexpected_transaction ambiguous_items order_mismatch period_mismatch incomplete_transaction reconciliation_stalled chargeback_reversal_ambiguous chargeback_reversal_unmatched test_history_reset erased_account_payment erased_account_not_closed)
  @statuses ~w(open resolved ignored)

  schema "billing_issues" do
    field(:provider, :string)
    field(:mode, :string)
    field(:kind, :string)
    field(:entity_type, :string)
    field(:external_id, :string)
    field(:details, :map, default: %{})
    field(:status, :string, default: "open")
    field(:resolution_note, :string)
    field(:resolved_at, :utc_datetime)

    belongs_to(:account, Account)
    belongs_to(:resolved_by, Account)

    timestamps()
  end

  def kinds, do: @kinds
  def statuses, do: @statuses

  def changeset(issue, attrs) do
    issue
    |> cast(attrs, [:provider, :mode, :kind, :entity_type, :external_id, :account_id, :details])
    |> validate_required([:provider, :mode, :kind, :entity_type, :external_id])
    |> validate_inclusion(:kind, @kinds)
    |> validate_inclusion(:mode, ~w(live test))
    |> unique_constraint([:provider, :mode, :kind, :external_id],
      name: :billing_issues_one_open_index
    )
  end

  def resolve_changeset(issue, attrs) do
    issue
    |> cast(attrs, [:status, :resolution_note, :resolved_by_id, :resolved_at])
    |> validate_required([:status, :resolution_note, :resolved_by_id, :resolved_at])
    |> validate_inclusion(:status, ~w(resolved ignored))
    |> validate_length(:resolution_note, min: 3, max: 1000)
  end
end
