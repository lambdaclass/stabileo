defmodule StabileoBilling.Sales do
  @moduledoc """
  Whether a new purchase may start now, for one account. Decided in one place for the checkout, a
  change of plan and the screens. Only new purchases ask: renewals, webhooks, reconciliation,
  refunds, cancellations, the payment method and the provider's portal never do, so closing sales
  leaves subscribers as they were. A checkout already open at the provider can still be paid, and
  is honored.
  """

  alias StabileoAi.CreditPolicy
  alias StabileoBilling.Access
  alias StabileoRepo.Features
  alias StabileoRepo.Schemas.Account

  @doc "`:ok`, or why `account` cannot buy in `mode`."
  def allowed(%Account{} = account, mode) do
    with :ok <- open_to(Features.billing_sales(mode), account), do: decided(mode)
  end

  defp open_to("open", _account), do: :ok

  defp open_to("staff", account) do
    if Access.role(account), do: :ok, else: {:error, :billing_sales_closed}
  end

  defp open_to(_closed, _account), do: {:error, :billing_sales_closed}

  @doc "Whether anyone may buy in `mode`, for the public price page."
  def open?(mode), do: Features.billing_sales(mode) == "open" and decided(mode) == :ok

  def decided(mode) do
    if CreditPolicy.undecided(mode) == [], do: :ok, else: {:error, :billing_policy_undecided}
  end
end
