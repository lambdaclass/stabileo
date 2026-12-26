defmodule StabileoRepo.Schemas.AiRequest do
  @moduledoc "One proxied request: its metadata and token counts, never its content."

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.Account

  @type t :: %__MODULE__{}

  @providers ~w(openrouter)
  @statuses ~w(started completed failed cancelled)
  @cost_statuses ~w(reported pending fetched missing)
  @operations ~w(chat build_shed build_footbridge build_building edit_model read_dxf read_pdf read_image engineering_review compare_alternatives explain_results other)
  @counts [
    :input_tokens,
    :cached_input_tokens,
    :cache_write_tokens,
    :output_tokens,
    :provider_cost_micros,
    :charged_micros
  ]

  schema "ai_requests" do
    field(:provider, :string)
    field(:model, :string)
    field(:status, :string, default: "started")
    field(:input_tokens, :integer, default: 0)
    field(:cached_input_tokens, :integer, default: 0)
    field(:cache_write_tokens, :integer, default: 0)
    field(:output_tokens, :integer, default: 0)
    field(:provider_cost_micros, :integer, default: 0)
    field(:charged_micros, :integer, default: 0)
    field(:bound_micros, :integer)
    field(:provider_request_id, :string)
    field(:cost_status, :string)
    field(:duration_ms, :integer)
    field(:finished_at, :utc_datetime)
    field(:operation, :string)
    field(:work_session_id, :string)
    field(:attempt, :integer, default: 0)

    belongs_to(:account, Account)

    timestamps()
  end

  def providers, do: @providers
  def statuses, do: @statuses
  def cost_statuses, do: @cost_statuses
  def operations, do: @operations

  def start_changeset(request, attrs) do
    request
    |> cast(attrs, [
      :account_id,
      :provider,
      :model,
      :operation,
      :work_session_id,
      :attempt,
      :bound_micros
    ])
    |> validate_required([:account_id, :provider, :model])
    |> validate_inclusion(:provider, @providers)
    |> validate_inclusion(:operation, @operations)
    |> validate_length(:model, max: 100)
    |> validate_format(:work_session_id, ~r/^[A-Za-z0-9_-]{8,64}$/)
    |> validate_number(:attempt, greater_than_or_equal_to: 0, less_than: 100)
    |> validate_number(:bound_micros, greater_than_or_equal_to: 0)
    |> assoc_constraint(:account)
  end

  def finish_changeset(request, attrs) do
    request
    |> cast(attrs, [
      :status,
      :provider_request_id,
      :cost_status,
      :duration_ms,
      :finished_at | @counts
    ])
    |> validate_required([:status, :finished_at])
    |> validate_final_status()
    |> validate_inclusion(:cost_status, @cost_statuses)
    |> validate_length(:provider_request_id, max: 200)
    |> validate_counts()
  end

  @doc "The cost OpenRouter reports for a generation after the request was cut, with its token counts."
  def cost_changeset(request, attrs) do
    request
    |> cast(attrs, [:cost_status | @counts])
    |> validate_required([:cost_status])
    |> validate_inclusion(:cost_status, @cost_statuses)
    |> validate_counts()
  end

  defp validate_final_status(changeset) do
    if get_field(changeset, :status) in (@statuses -- ["started"]),
      do: changeset,
      else: add_error(changeset, :status, "is invalid")
  end

  defp validate_counts(changeset) do
    Enum.reduce(@counts, changeset, fn field, acc ->
      validate_number(acc, field, greater_than_or_equal_to: 0)
    end)
  end
end
