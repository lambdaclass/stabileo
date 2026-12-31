defmodule StabileoBilling.Workers.CancelRefunded do
  @moduledoc """
  Cancels at the provider, at once, a subscription whose current period was refunded in full: a
  refund at the provider leaves the subscription renewing. It asks again before canceling.
  """

  use Oban.Worker,
    queue: :billing,
    max_attempts: 10,
    unique: [
      keys: [:subscription_id],
      period: :infinity,
      states: [:available, :scheduled, :executing, :retryable]
    ]

  alias StabileoBilling.{Cancellation, Fulfillment}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.BillingSubscription

  def enqueue(%BillingSubscription{id: id}),
    do: %{"subscription_id" => id} |> new() |> Oban.insert()

  @impl Oban.Worker
  def perform(%Oban.Job{args: %{"subscription_id" => id}}) do
    sub = Repo.get(BillingSubscription, id)

    if sub && Fulfillment.refunded?(sub), do: Cancellation.at_once(sub), else: :ok
  end
end
