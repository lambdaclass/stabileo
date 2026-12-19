defmodule StabileoAi.PaymentJSON do
  @moduledoc false

  alias StabileoRepo.Schemas.AiPayment

  def payment(%AiPayment{} = payment) do
    %{
      id: payment.id,
      source: payment.source,
      amount_cents: payment.amount_cents,
      currency: payment.currency,
      status: payment.status,
      refunded_cents: payment.refunded_cents,
      paid_at: payment.paid_at,
      inserted_at: payment.inserted_at
    }
  end
end
