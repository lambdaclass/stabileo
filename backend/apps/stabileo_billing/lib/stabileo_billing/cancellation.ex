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

  @doc """
  Ends a subscription known only by its provider's id, as after its account was erased, and saves
  the answer when we still have the subscription. One the provider does not know, or already set to
  end by itself, charges nothing more and counts as done.
  """
  def end_external(provider, mode, external_id) do
    with {:ok, module} <- StabileoBilling.module_for(provider),
         true <- module.mode() == mode || {:error, :other_mode} do
      case canceled(module, external_id) do
        {:ok, raw} -> keep(provider, mode, external_id, raw)
        {:error, {:http_error, 404, _body}} -> :ok
        {:error, reason} -> ending(module.get_subscription(external_id), reason)
      end
    end
  end

  defp ending({:ok, %{"scheduled_change" => %{"action" => "cancel"}}}, _reason), do: :ok
  defp ending(_other, reason), do: {:error, reason}

  defp keep(provider, mode, external_id, raw) do
    case Repo.get_by(BillingSubscription,
           provider: provider,
           mode: mode,
           external_id: external_id
         ) do
      nil ->
        :ok

      sub ->
        with {:ok, snapshot} <- Payload.subscription(raw),
             {:ok, _saved} <- save(sub, snapshot),
             do: :ok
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
