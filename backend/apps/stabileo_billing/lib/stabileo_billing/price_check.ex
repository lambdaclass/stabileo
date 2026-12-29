defmodule StabileoBilling.PriceCheck do
  @moduledoc """
  Compares a price as the provider has it (Paddle's price entity, with its product) with the
  version we announce. In `live` the tax must also be added to the price, as the published offer
  says, and the product be in the decided tax category.
  """

  alias StabileoAi.CreditPolicy
  alias StabileoRepo.Schemas.BillingPrice

  @tax_mode "external"

  def tax_mode, do: @tax_mode

  @doc "The names of the fields that differ or are missing; `[]` when the price is the announced one."
  def mismatches(%BillingPrice{} = price, external_product_id, entity, mode) do
    checks = terms(price, external_product_id, entity) ++ taxes(entity, mode)
    for {field, false} <- checks, do: field
  end

  defp terms(price, external_product_id, entity) do
    [
      {"status", entity["status"] == "active"},
      {"product_id", external_product_id in [nil, entity["product_id"]]},
      {"product_status", get_in(entity, ["product", "status"]) == "active"},
      {"unit_price",
       entity["unit_price"] == %{
         "amount" => Integer.to_string(price.unit_amount),
         "currency_code" => price.currency
       }},
      {"unit_price_overrides", entity["unit_price_overrides"] in [nil, []]},
      {"billing_cycle", entity["billing_cycle"] == cycle(price)},
      {"trial_period", is_nil(entity["trial_period"])},
      {"quantity", entity["quantity"] == %{"minimum" => 1, "maximum" => 1}}
    ]
  end

  defp cycle(%{interval: nil}), do: nil

  defp cycle(price),
    do: %{"interval" => price.interval, "frequency" => price.interval_count}

  defp taxes(entity, "live") do
    [
      {"tax_mode", entity["tax_mode"] == @tax_mode},
      {"tax_category",
       get_in(entity, ["product", "tax_category"]) == CreditPolicy.get("tax_category", "live")}
    ]
  end

  defp taxes(_entity, _test), do: []
end
