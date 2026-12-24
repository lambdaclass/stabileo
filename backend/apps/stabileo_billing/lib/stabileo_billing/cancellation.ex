defmodule StabileoBilling.Cancellation do
  @moduledoc """
  Cancels a subscription at its provider at once and records what the provider answers. One that
  the provider already canceled counts as done.
  """

  alias StabileoBilling.Fulfillment
  alias StabileoBilling.Paddle.Payload
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.BillingSubscription

  def at_once(%BillingSubscription{} = sub) do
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
