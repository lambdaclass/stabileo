defmodule StabileoRepo.Schemas.AccountAnnotation do
  @moduledoc """
  What admins note about an account, kept apart from what the person enters: the admin site
  shows it beside the account's own values and never writes those. `institution_id` assigns the
  account to an institution whatever its email.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, Institution}

  @type t :: %__MODULE__{}

  @fields [:name, :company, :job_title, :country, :institution_id, :notes]

  schema "account_annotations" do
    field(:name, :string)
    field(:company, :string)
    field(:job_title, :string)
    field(:country, :string)
    field(:notes, :string)

    belongs_to(:account, Account)
    belongs_to(:institution, Institution)
    belongs_to(:updated_by, Account)

    timestamps()
  end

  def fields, do: @fields

  def changeset(annotation, attrs) do
    annotation
    |> cast(attrs, @fields)
    |> then(fn cs ->
      Enum.reduce(
        [:name, :company, :job_title, :notes],
        cs,
        &update_change(&2, &1, fn v -> blank(v) end)
      )
    end)
    |> update_change(:country, &country/1)
    |> validate_required([:account_id])
    |> validate_length(:name, max: 255)
    |> validate_length(:company, max: 255)
    |> validate_length(:job_title, max: 255)
    |> validate_length(:notes, max: 2000)
    |> validate_format(:country, ~r/^[A-Z]{2}$/, message: "must be a two-letter ISO code")
    |> foreign_key_constraint(:account_id)
    |> foreign_key_constraint(:institution_id)
    |> unique_constraint(:account_id)
  end

  defp blank(value) when is_binary(value) do
    case String.trim(value) do
      "" -> nil
      text -> text
    end
  end

  defp blank(value), do: value

  defp country(value) when is_binary(value),
    do: value |> String.trim() |> String.upcase() |> blank()

  defp country(value), do: value
end
