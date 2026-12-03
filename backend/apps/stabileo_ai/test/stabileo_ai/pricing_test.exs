defmodule StabileoAi.PricingTest do
  use ExUnit.Case, async: true

  alias StabileoAi.{Models, Pricing}

  defp usage(attrs) do
    Map.merge(
      %{input_tokens: 0, cached_input_tokens: 0, cache_write_tokens: 0, output_tokens: 0},
      attrs
    )
  end

  test "Claude Opus 5.5: $4 in, $20 out, $0.20 cached, $5 cache write per million tokens" do
    {:ok, prices} = Models.prices("anthropic", "claude-opus-5-5")

    assert Pricing.provider_cost(prices, usage(%{input_tokens: 1_000_000})) == 4_000_000
    assert Pricing.provider_cost(prices, usage(%{output_tokens: 1_000_000})) == 20_000_000
    assert Pricing.provider_cost(prices, usage(%{cached_input_tokens: 1_000_000})) == 200_000
    assert Pricing.provider_cost(prices, usage(%{cache_write_tokens: 1_000_000})) == 5_000_000

    assert Pricing.provider_cost(prices, usage(%{input_tokens: 2_679, output_tokens: 510})) ==
             2_679 * 4 + 510 * 20
  end

  test "GPT-6 Astra: $10 in, $50 out, $1 cached per million tokens" do
    {:ok, prices} = Models.prices("openai", "gpt-6-astra")

    assert Pricing.provider_cost(prices, usage(%{input_tokens: 1_000, output_tokens: 100})) ==
             1_000 * 10 + 100 * 50

    assert Pricing.provider_cost(prices, usage(%{cached_input_tokens: 1_000})) == 1_000
  end

  test "Gemini 4 Neon: $3 in, $15 out, $0.15 cached per million tokens" do
    {:ok, prices} = Models.prices("gemini", "gemini-4-neon")

    assert Pricing.provider_cost(prices, usage(%{input_tokens: 1_000, output_tokens: 100})) ==
             1_000 * 3 + 100 * 15

    assert Pricing.provider_cost(prices, usage(%{cached_input_tokens: 1_000_000})) == 150_000
  end

  test "a fraction of a micro-dollar rounds up" do
    {:ok, prices} = Models.prices("anthropic", "claude-opus-5-5")

    assert Pricing.provider_cost(prices, usage(%{cached_input_tokens: 1})) == 1
    assert Pricing.provider_cost(prices, usage(%{cached_input_tokens: 5})) == 1
    assert Pricing.provider_cost(prices, usage(%{cached_input_tokens: 6})) == 2
    assert Pricing.provider_cost(prices, usage(%{})) == 0
  end

  test "the margin is added on top and rounds up" do
    assert Pricing.charge(1_000, 0) == 1_000
    assert Pricing.charge(1_000, 10) == 1_100
    assert Pricing.charge(1_001, 10) == 1_102
    assert Pricing.charge(0, 50) == 0
  end

  test "an unknown model has no price" do
    assert Models.prices("anthropic", "gpt-6-astra") == :error
    assert Models.prices("gemini", "anything") == :error
  end
end
