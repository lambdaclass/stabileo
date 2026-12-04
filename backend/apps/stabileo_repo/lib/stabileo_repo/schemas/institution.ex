defmodule StabileoRepo.Schemas.Institution do
  @moduledoc """
  A university, company or other body the team catalogues. Its accounts are the ones an admin
  assigned to it and, unless assigned elsewhere, the ones whose email is at one of its domains
  (`StabileoRepo.Schemas.InstitutionDomain`). Removing it sets `is_active` to false.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, InstitutionDomain}

  @type t :: %__MODULE__{}

  @kinds ~w(university company government professional school other)

  schema "institutions" do
    field(:name, :string)
    field(:kind, :string, default: "other")
    field(:country, :string)
    field(:city, :string)
    field(:engineering, :boolean, default: false)
    field(:website, :string)
    field(:notes, :string)
    field(:is_active, :boolean, default: true)
    field(:auto, :boolean, default: false)

    belongs_to(:created_by, Account)
    has_many(:domains, InstitutionDomain)

    timestamps()
  end

  def kinds, do: @kinds

  def changeset(institution, attrs) do
    institution
    |> cast(attrs, [:name, :kind, :country, :city, :engineering, :website, :notes])
    |> update_change(:name, &blank_to_nil/1)
    |> update_change(:city, &blank_to_nil/1)
    |> update_change(:website, &blank_to_nil/1)
    |> update_change(:notes, &blank_to_nil/1)
    |> update_change(:country, &country/1)
    |> validate_required([:name, :kind])
    |> validate_length(:name, min: 1, max: 255)
    |> validate_length(:city, max: 255)
    |> validate_length(:website, max: 255)
    |> validate_length(:notes, max: 2000)
    |> validate_inclusion(:kind, @kinds)
    |> validate_format(:country, ~r/^[A-Z]{2}$/, message: "must be a two-letter ISO code")
  end

  defp blank_to_nil(value) when is_binary(value) do
    case String.trim(value) do
      "" -> nil
      text -> text
    end
  end

  defp blank_to_nil(value), do: value

  defp country(value) when is_binary(value),
    do: value |> String.trim() |> String.upcase() |> blank_to_nil()

  defp country(value), do: value
end
