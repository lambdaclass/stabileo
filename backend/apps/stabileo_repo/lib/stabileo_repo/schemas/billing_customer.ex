defmodule StabileoRepo.Schemas.BillingCustomer do
  @moduledoc "The provider's customer for an account, per provider and mode. Created by Stabileo before a checkout."

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.Account

  @type t :: %__MODULE__{}

  schema "billing_customers" do
    field(:provider, :string)
    field(:mode, :string)
    field(:external_id, :string)
    field(:email, :string)

    belongs_to(:account, Account)

    timestamps()
  end

  def changeset(customer, attrs) do
    customer
    |> cast(attrs, [:account_id, :provider, :mode, :external_id, :email])
    |> validate_required([:account_id, :provider, :mode, :external_id])
    |> validate_inclusion(:provider, ~w(paddle simulated))
    |> validate_inclusion(:mode, ~w(live test))
    |> validate_length(:external_id, max: 255)
    |> assoc_constraint(:account)
    |> unique_constraint([:provider, :mode, :account_id])
    |> unique_constraint([:provider, :mode, :external_id])
  end
end
