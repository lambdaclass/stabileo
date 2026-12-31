defmodule StabileoBilling.Versions do
  @moduledoc """
  Which of two snapshots of one provider transaction is kept. Paddle's `updated_at` orders them.
  At the same instant the snapshot that went further wins (`draft` < `ready` < `billed`,
  `past_due` < `paid` < `completed`, `canceled`), one without the subscription id never replaces
  one with it, and two different final states are a conflict for staff. A snapshot without
  `updated_at` replaces only one without it too. Pure: `incoming` has `updated_at`, `status` and
  `subscription_id`; `kept` has `provider_updated_at`, `status` and `external_subscription_id`.
  """

  @rank %{
    "draft" => 0,
    "ready" => 1,
    "billed" => 2,
    "past_due" => 2,
    "paid" => 3,
    "completed" => 4,
    "canceled" => 4
  }

  @type verdict :: :yes | :no | {:conflict, map()}

  @spec supersedes(map(), map()) :: verdict()
  def supersedes(_incoming, %{provider_updated_at: nil}), do: :yes
  def supersedes(%{updated_at: nil}, _kept), do: :no

  def supersedes(incoming, kept) do
    case DateTime.compare(incoming.updated_at, kept.provider_updated_at) do
      :gt -> :yes
      :lt -> :no
      :eq -> tie(incoming, kept)
    end
  end

  defp tie(incoming, kept) do
    a = Map.get(@rank, incoming.status, -1)
    b = Map.get(@rank, kept.status, -1)

    cond do
      a == 4 and b == 4 and incoming.status != kept.status ->
        {:conflict, %{statuses: [kept.status, incoming.status], updated_at: incoming.updated_at}}

      a != b ->
        if a > b, do: :yes, else: :no

      is_binary(kept.external_subscription_id) and is_nil(incoming.subscription_id) ->
        :no

      true ->
        :yes
    end
  end
end
