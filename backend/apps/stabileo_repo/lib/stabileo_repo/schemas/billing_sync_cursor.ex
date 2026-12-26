defmodule StabileoRepo.Schemas.BillingSyncCursor do
  @moduledoc """
  Where reconciliation stopped reading a provider resource. A run moves it forward only after a page
  is applied, and marks it complete only when the provider said there was nothing more, so a run cut
  by an error, a rate limit or the page cap resumes where it stopped.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  @type t :: %__MODULE__{}
  @timestamps_opts [type: :utc_datetime_usec]
  @resources ~w(events transactions subscriptions)

  schema "billing_sync_cursors" do
    field(:provider, :string)
    field(:mode, :string)
    field(:resource, :string)
    field(:cursor, :string)
    field(:watermark, :utc_datetime_usec)
    field(:complete, :boolean, default: false)
    field(:pages, :integer, default: 0)
    field(:last_run_at, :utc_datetime_usec)
    field(:last_error, :string)
    field(:retry_after, :utc_datetime_usec)

    timestamps()
  end

  def resources, do: @resources

  def changeset(cursor, attrs) do
    cursor
    |> cast(attrs, [
      :provider,
      :mode,
      :resource,
      :cursor,
      :watermark,
      :complete,
      :pages,
      :last_run_at,
      :last_error,
      :retry_after
    ])
    |> validate_required([:provider, :mode, :resource])
    |> validate_inclusion(:provider, ~w(paddle simulated))
    |> validate_inclusion(:mode, ~w(live test))
    |> validate_inclusion(:resource, @resources)
    |> unique_constraint([:provider, :mode, :resource])
  end
end
