defmodule StabileoBilling.JSON do
  @moduledoc false

  alias StabileoRepo.Schemas.{
    BillingAdjustment,
    BillingIssue,
    BillingOrder,
    BillingPrice,
    BillingProduct,
    BillingRefundRequest,
    BillingSubscription,
    BillingTransaction
  }

  def product(%BillingProduct{} = p) do
    %{
      id: p.id,
      key: p.key,
      kind: p.kind,
      name: p.name,
      description: p.description,
      entitlements: p.entitlements,
      position: p.position,
      is_active: p.is_active
    }
  end

  def price(nil), do: nil

  def price(%BillingPrice{} = p) do
    %{
      id: p.id,
      product_id: p.product_id,
      version: p.version,
      currency: p.currency,
      unit_amount: p.unit_amount,
      interval: p.interval,
      interval_count: p.interval_count,
      credits: p.credits,
      credit_expiry: p.credit_expiry,
      region: p.region,
      is_active: p.is_active,
      note: p.note,
      inserted_at: p.inserted_at
    }
  end

  def admin_price(%BillingPrice{} = p) do
    p
    |> price()
    |> Map.put(
      :provider_prices,
      Enum.map(
        p.provider_prices,
        &Map.take(&1, [:provider, :mode, :external_product_id, :external_price_id])
      )
    )
  end

  def offer(%{product: product, price: price}),
    do: product |> product() |> Map.put(:price, price(price))

  def subscription(nil), do: nil

  def subscription(%BillingSubscription{} = s) do
    %{
      id: s.id,
      provider: s.provider,
      mode: s.mode,
      external_id: s.external_id,
      status: s.status,
      plan: plan_of(s),
      price: if(Ecto.assoc_loaded?(s.price), do: price(s.price)),
      current_period_start: s.current_period_start,
      current_period_end: s.current_period_end,
      cancel_at_period_end: s.cancel_at_period_end,
      started_at: s.started_at,
      canceled_at: s.canceled_at,
      account_id: s.account_id
    }
  end

  defp plan_of(%{price: %BillingPrice{product: %BillingProduct{key: key}}}), do: key
  defp plan_of(_s), do: nil

  def order(%BillingOrder{} = o) do
    %{
      id: o.id,
      kind: o.kind,
      status: o.status,
      provider: o.provider,
      mode: o.mode,
      price_id: o.price_id,
      external_id: o.external_id,
      checkout_url: o.checkout_url,
      completed_at: o.completed_at,
      inserted_at: o.inserted_at
    }
  end

  def transaction(%BillingTransaction{} = t) do
    %{
      id: t.id,
      provider: t.provider,
      mode: t.mode,
      external_id: t.external_id,
      kind: t.kind,
      status: t.status,
      currency: t.currency,
      subtotal: t.subtotal,
      discount: t.discount,
      tax: t.tax,
      total: t.total,
      fee: t.fee,
      earnings: t.earnings,
      refunded_amount: t.refunded_amount,
      credits_granted_micros: t.credits_granted_micros,
      credits_reversed_micros: t.credits_reversed_micros,
      country: t.country,
      invoice_number: t.invoice_number,
      period_start: t.period_start,
      period_end: t.period_end,
      billed_at: t.billed_at,
      account_id: t.account_id,
      product: product_key(t),
      inserted_at: t.inserted_at
    }
  end

  defp product_key(%{price: %BillingPrice{product: %BillingProduct{key: key}}}), do: key
  defp product_key(_t), do: nil

  def adjustment(%BillingAdjustment{} = a) do
    Map.take(a, [
      :id,
      :transaction_id,
      :account_id,
      :provider,
      :mode,
      :external_id,
      :action,
      :type,
      :status,
      :currency,
      :amount,
      :tax,
      :reason,
      :credits_reversed_micros,
      :credits_unrecovered_micros,
      :credits_restored_micros,
      :restored_at,
      :applied_at,
      :inserted_at
    ])
  end

  def refund_request(%BillingRefundRequest{} = r) do
    %{
      id: r.id,
      transaction_id: r.transaction_id,
      transaction_external_id:
        if(Ecto.assoc_loaded?(r.transaction), do: r.transaction.external_id),
      account_id: if(Ecto.assoc_loaded?(r.transaction), do: r.transaction.account_id),
      provider: r.provider,
      mode: r.mode,
      type: r.type,
      amount: r.amount,
      currency: if(Ecto.assoc_loaded?(r.transaction), do: r.transaction.currency),
      reason: r.reason,
      status: r.status,
      adjustment_external_id: r.adjustment_external_id,
      error: r.error,
      requested_by: if(Ecto.assoc_loaded?(r.admin) && r.admin, do: r.admin.email),
      settled_by: if(Ecto.assoc_loaded?(r.settled_by) && r.settled_by, do: r.settled_by.email),
      settle_note: r.settle_note,
      sent_at: r.sent_at,
      settled_at: r.settled_at,
      inserted_at: r.inserted_at
    }
  end

  def issue(%BillingIssue{} = i) do
    %{
      id: i.id,
      provider: i.provider,
      mode: i.mode,
      kind: i.kind,
      entity_type: i.entity_type,
      external_id: i.external_id,
      account_id: i.account_id,
      email: if(Ecto.assoc_loaded?(i.account) && i.account, do: i.account.email),
      details: i.details,
      status: i.status,
      resolution_note: i.resolution_note,
      resolved_by:
        if(Ecto.assoc_loaded?(i.resolved_by) && i.resolved_by, do: i.resolved_by.email),
      resolved_at: i.resolved_at,
      inserted_at: i.inserted_at
    }
  end

  def credits(%{balance_micros: balance, by_origin: by_origin, expiring: expiring}) do
    %{balance_micros: balance, by_origin: by_origin, expiring: expiring}
  end

  def credits(nil), do: nil
end
