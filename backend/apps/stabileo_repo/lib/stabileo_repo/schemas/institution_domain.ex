defmodule StabileoRepo.Schemas.InstitutionDomain do
  @moduledoc """
  An email domain that belongs to an institution, without the `@`: `fi.uba.ar` takes
  `x@fi.uba.ar` and `x@alumnos.fi.uba.ar`. One institution per domain.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.Institution

  @type t :: %__MODULE__{}

  schema "institution_domains" do
    field(:domain, :string)

    belongs_to(:institution, Institution)

    timestamps()
  end

  def changeset(domain, attrs) do
    domain
    |> cast(attrs, [:domain, :institution_id])
    |> update_change(:domain, &normalize/1)
    |> validate_required([:domain, :institution_id])
    |> validate_length(:domain, max: 255)
    |> validate_format(:domain, ~r/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/,
      message: "must be a domain like fi.uba.ar"
    )
    |> foreign_key_constraint(:institution_id)
    |> unique_constraint(:domain, message: "already belongs to an institution")
  end

  def normalize(value) when is_binary(value),
    do: value |> String.trim() |> String.trim_leading("@") |> String.downcase()

  def normalize(value), do: value
end
