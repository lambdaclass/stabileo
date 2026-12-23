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

  alias StabileoBilling.Fulfillment
  alias StabileoBilling.Paddle.Payload
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.BillingSubscription

  def enqueue(%BillingSubscription{id: id}),
    do: %{"subscription_id" => id} |> new() |> Oban.insert()

  @impl Oban.Worker
  def perform(%Oban.Job{args: %{"subscription_id" => id}}) do
    sub = Repo.get(BillingSubscription, id)

    if sub && Fulfillment.duplicate?(sub), do: cancel(sub), else: :ok
  end

  defp cancel(sub) do
    with {:ok, module} <- StabileoBilling.module_for(sub.provider),
         {:ok, raw} <- canceled(module, sub.external_id),
         {:ok, snapshot} <- Payload.subscription(raw),
         {:ok, _saved} <- save(sub, snapshot) do
      :ok
    end
  end

  defp canceled(module, external_id) do
    with {:error, reason} <- module.cancel_subscription(external_id, :immediately) do
      case module.get_subscription(external_id) do
        {:ok, %{"status" => "canceled"} = raw} -> {:ok, raw}
        _ -> {:error, reason}
      end
    end
  end

  defp save(sub, snapshot) do
    Repo.transaction(fn ->
      case Fulfillment.apply_subscription(sub.provider, sub.mode, snapshot) do
        {:ok, saved} -> saved
        {:error, reason} -> Repo.rollback(reason)
      end
    end)
  end
end
