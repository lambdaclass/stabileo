defmodule StabileoAi.CreditPolicy do
  @moduledoc """
  How credits are spent, when they expire and what a refund, a chargeback or a plan change does to
  them. Staff change it from the admin site (`ai_credit_policy` in `system_settings`); until the
  commercial terms are approved the defaults below are the sandbox's provisional rules.

  There is no automatic top-up, no transfer between accounts and no conversion of credits into
  money: none of them is a setting because none of them exists.
  """

  alias StabileoRepo.Features

  @origins ~w(subscription promo welcome compensation admin legacy purchase)
  @undecided "undecided"
  @defaults %{
    "spending_order" => "expiring_first",
    "origin_priority" => @origins,
    "welcome_expiry_days" => nil,
    "end_period_credits_on_immediate_cancel" => true,
    "plan_change_credits" => "prorated_difference",
    "refund_credits" => "proportional",
    "chargeback_credits" => "all_granted",
    "refund_reach" => @undecided,
    "tax_category" => @undecided,
    "refund_expired" => "skip",
    "packs_require_plan" => false,
    "top_ups" => "plan_exhausted",
    "confirm_above_credits" => 100,
    "per_operation_cap_credits" => nil,
    "monthly_cap_credits" => nil
  }
  @sandbox %{"refund_reach" => "lot_only", "tax_category" => "standard"}
  @choices %{
    "spending_order" => ~w(expiring_first oldest_first),
    "plan_change_credits" => ~w(prorated_difference none),
    "refund_credits" => ~w(proportional all_granted),
    "chargeback_credits" => ~w(all_granted proportional),
    "refund_reach" => ~w(lot_then_balance lot_only),
    "refund_expired" => ~w(skip include),
    "tax_category" => ~w(standard saas),
    "top_ups" => ~w(plan_exhausted plan anyone)
  }

  @doc """
  The rules a mode starts from. In both, a refund never takes back credits that expired unused
  (`skip`): they already left the balance; and top-ups are sold on the launch rule
  (`top_ups: plan_exhausted`: a live Stabileo+ whose included credits ran out). `anyone` is the lab
  policy the first sandbox purchases were made under, and with it `packs_require_plan` still
  decides. The sandbox (`test`) tries a provisional rule: a refund takes back only what is left of
  the purchase it refunds (`lot_only`), and what it cannot take back is raised for review. `live`
  has no answer to that yet (`undecided/1`): nothing is sold until staff name one, and a refund
  that came all the same would follow `lot_only`. `tax_category` is the category the provider
  taxes the products under, undecided in `live` too.
  """
  def defaults(mode \\ "live")
  def defaults("test"), do: Map.merge(@defaults, @sandbox)
  def defaults(_mode), do: @defaults

  @doc "The rules `mode` still needs someone to decide before anything is sold in it."
  def undecided(mode),
    do: for({key, @undecided} <- current(mode), do: key)

  def current(mode \\ "live"), do: Map.merge(defaults(mode), Features.ai_credit_policy(mode))

  def get(key, mode \\ "live"), do: Map.fetch!(current(mode), key)

  @doc "Checks a policy change: only known keys, each with an allowed value."
  def validate(changes, mode \\ "live")

  def validate(changes, mode) when is_map(changes) do
    errors =
      Enum.reduce(changes, %{}, fn {key, value}, errors ->
        case check(key, value) do
          :ok -> errors
          {:error, message} -> Map.put(errors, key, [message])
        end
      end)

    if errors == %{},
      do: {:ok, Map.merge(current(mode), changes)},
      else: {:error, {:validation, errors}}
  end

  def validate(_changes, _mode), do: {:error, {:validation, %{"policy" => ["must be an object"]}}}

  defp check(key, value) when is_map_key(@choices, key) do
    if value in @choices[key],
      do: :ok,
      else: {:error, "must be one of #{Enum.join(@choices[key], ", ")}"}
  end

  defp check("origin_priority", value) when is_list(value) do
    if Enum.sort(value) == Enum.sort(@origins),
      do: :ok,
      else: {:error, "must list each origin once: #{Enum.join(@origins, ", ")}"}
  end

  defp check("welcome_expiry_days", value)
       when is_nil(value) or (is_integer(value) and value in 1..3650),
       do: :ok

  defp check("confirm_above_credits", value) when is_integer(value) and value >= 0, do: :ok

  defp check(key, value)
       when key in ["per_operation_cap_credits", "monthly_cap_credits"] and
              (is_nil(value) or (is_integer(value) and value > 0)),
       do: :ok

  defp check(key, value)
       when key in ["end_period_credits_on_immediate_cancel", "packs_require_plan"] and
              is_boolean(value),
       do: :ok

  defp check(key, _value) when is_map_key(@defaults, key), do: {:error, "is invalid"}
  defp check(_key, _value), do: {:error, "is not a policy setting"}

  @doc "Lots in the order they are spent: soonest to expire first, never-expiring last, then by origin."
  def spending_order(lots, mode \\ "live") do
    policy = current(mode)
    rank = policy["origin_priority"] |> Enum.with_index() |> Map.new()
    Enum.sort_by(lots, &sort_key(policy["spending_order"], &1, rank))
  end

  defp sort_key("oldest_first", lot, rank),
    do: {micros(lot.inserted_at), Map.get(rank, lot.origin, 99)}

  defp sort_key(_expiring_first, %{expires_at: nil} = lot, rank),
    do: {1, 0, Map.get(rank, lot.origin, 99), micros(lot.inserted_at)}

  defp sort_key(_expiring_first, lot, rank),
    do: {0, micros(lot.expires_at), Map.get(rank, lot.origin, 99), micros(lot.inserted_at)}

  defp micros(at), do: DateTime.to_unix(at, :microsecond)

  @doc "When credits of an origin granted now expire, when the policy sets it; nil for never."
  def expiry_for(origin, mode \\ "live")

  def expiry_for("welcome", mode) do
    case get("welcome_expiry_days", mode) do
      nil -> nil
      days -> DateTime.add(StabileoRepo.Clock.utc_now(), days * 86_400)
    end
  end

  def expiry_for(_origin, _mode), do: nil

  @doc "When credits from a price granted at `from` for a period ending `period_end` expire."
  def price_expiry("period_end", _from, period_end), do: period_end
  def price_expiry("never", _from, _period_end), do: nil

  def price_expiry("days:" <> days, from, _period_end),
    do: DateTime.add(from, String.to_integer(days) * 86_400)
end
