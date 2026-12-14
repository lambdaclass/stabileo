defmodule StabileoAi.PricingTest do
  use ExUnit.Case, async: true

  alias StabileoAi.Pricing

  test "a token is one cent of balance" do
    assert Pricing.token_micros() == 10_000
  end

  test "at a token worth a cent at OpenRouter, a request costs what OpenRouter charged" do
    assert Pricing.charge(14_000, 10_000) == 14_000
    assert Pricing.charge(1, 10_000) == 1
    assert Pricing.charge(0, 10_000) == 0
  end

  test "a token worth less at OpenRouter takes more balance, rounded up to the micro-dollar" do
    assert Pricing.charge(14_000, 8_000) == 17_500
    assert Pricing.charge(1_000, 5_000) == 2_000
    assert Pricing.charge(1, 8_000) == 2
    assert Pricing.charge(1_001, 9_000) == 1_113
  end
end
