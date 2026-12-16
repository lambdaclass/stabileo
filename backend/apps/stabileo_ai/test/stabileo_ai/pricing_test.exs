defmodule StabileoAi.PricingTest do
  use ExUnit.Case, async: true

  alias StabileoAi.Pricing

  test "a token is one cent of balance" do
    assert Pricing.token_micros() == 10_000
  end

  test "at 50 % a request takes 1.5 times what OpenRouter charged" do
    assert Pricing.charge(14_000, 50) == 21_000
    assert Pricing.charge(10_000, 50) == 15_000
    assert div(Pricing.charge(10_000, 50), Pricing.token_micros()) == 1
  end

  test "at 0 % a request takes what OpenRouter charged" do
    assert Pricing.charge(14_000, 0) == 14_000
    assert Pricing.charge(1, 0) == 1
    assert Pricing.charge(0, 0) == 0
  end

  test "other markups scale the cost, rounded up to the micro-dollar" do
    assert Pricing.charge(14_000, 20) == 16_800
    assert Pricing.charge(14_000, 100) == 28_000
    assert Pricing.charge(14_000, 500) == 84_000
    assert Pricing.charge(1, 50) == 2
    assert Pricing.charge(1_001, 25) == 1_252
  end
end
