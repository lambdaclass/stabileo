defmodule StabileoAi.Pricing do
  @moduledoc false

  @million 1_000_000

  @doc "What the provider charges for `usage`, in micro-dollars, rounded up."
  def provider_cost(prices, usage) do
    total =
      usage.input_tokens * prices.input +
        usage.cached_input_tokens * prices.cached_input +
        usage.cache_write_tokens * prices.cache_write +
        usage.output_tokens * prices.output

    ceil_div(total, @million)
  end

  @doc "The provider's cost plus `margin_percent`, rounded up."
  def charge(provider_cost, margin_percent),
    do: ceil_div(provider_cost * (100 + margin_percent), 100)

  defp ceil_div(numerator, denominator), do: div(numerator + denominator - 1, denominator)
end
