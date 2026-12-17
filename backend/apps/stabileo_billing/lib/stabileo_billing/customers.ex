defmodule StabileoBilling.Customers do
  @moduledoc """
  The provider's customer for an account, made once per provider and mode before the first
  checkout, so every later transaction can be traced to its account by the customer id alone. The
  email is the account's at that moment; an email changed later does not move the customer.
  """

  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{Account, BillingCustomer}

  @doc "Call under the account's lock."
  def ensure(%Account{} = account, provider) do
    case Repo.get_by(BillingCustomer,
           account_id: account.id,
           provider: provider.name(),
           mode: provider.mode()
         ) do
      %BillingCustomer{} = customer ->
        {:ok, customer}

      nil ->
        with {:ok, external_id} <-
               provider.create_customer(%{email: account.email, account_id: account.id}) do
          %BillingCustomer{}
          |> BillingCustomer.changeset(%{
            account_id: account.id,
            provider: provider.name(),
            mode: provider.mode(),
            external_id: external_id,
            email: account.email
          })
          |> Repo.insert()
        end
    end
  end

  def get(account_id, provider) do
    Repo.get_by(BillingCustomer,
      account_id: account_id,
      provider: provider.name(),
      mode: provider.mode()
    )
  end
end
