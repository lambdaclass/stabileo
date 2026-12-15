defmodule StabileoAi.PricingTest do
  use ExUnit.Case, async: true

  alias StabileoAi.Pricing

  test "the margin is added on top of OpenRouter's cost and rounds up" do
    assert Pricing.charge(1_000, 0) == 1_000
    assert Pricing.charge(1_000, 50) == 1_500
    assert Pricing.charge(1_000, 10) == 1_100
    assert Pricing.charge(1_001, 10) == 1_102
    assert Pricing.charge(1, 50) == 2
    assert Pricing.charge(0, 50) == 0
  end
end
