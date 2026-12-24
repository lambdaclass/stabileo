defmodule StabileoBilling.Workers.CancelDuplicate do
  @moduledoc """
  Cancels at the provider, at once, a subscription whose account already had another. It asks again
  whether it is still a duplicate before canceling. The payment is not refunded: the
  `duplicate_subscription` issue asks staff to do it.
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

    if sub && Fulfillment.duplicate?(sub), do: Cancellation.at_once(sub), else: :ok
  end
end
