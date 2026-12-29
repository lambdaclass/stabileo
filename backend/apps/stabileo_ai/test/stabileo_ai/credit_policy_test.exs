defmodule StabileoAi.CreditPolicyTest do
  use StabileoRepo.DataCase, async: false

  alias StabileoAi.CreditPolicy
  alias StabileoRepo.Features

  test "a top-up needs a plan whose included credits ran out, in every mode" do
    for mode <- ["live", "test"],
        do: assert(CreditPolicy.get("top_ups", mode) == "plan_exhausted")
  end

  test "how far a live refund reaches is undecided until someone names it, not by editing another rule" do
    assert CreditPolicy.undecided("live") == ["refund_reach", "tax_category"]
    assert CreditPolicy.undecided("test") == []

    {:ok, policy} = CreditPolicy.validate(%{"monthly_cap_credits" => 500}, "live")
    {:ok, _} = Features.set_ai_credit_policy(policy, "live")
    assert CreditPolicy.undecided("live") == ["refund_reach", "tax_category"]

    assert {:error, {:validation, %{"refund_reach" => _}}} =
             CreditPolicy.validate(%{"refund_reach" => "undecided"}, "live")

    {:ok, policy} = CreditPolicy.validate(%{"refund_reach" => "lot_only"}, "live")
    {:ok, _} = Features.set_ai_credit_policy(policy, "live")
    assert CreditPolicy.undecided("live") == ["tax_category"]

    assert {:error, {:validation, %{"tax_category" => _}}} =
             CreditPolicy.validate(%{"tax_category" => "ebooks"}, "live")

    {:ok, policy} = CreditPolicy.validate(%{"tax_category" => "saas"}, "live")
    {:ok, _} = Features.set_ai_credit_policy(policy, "live")
    assert CreditPolicy.undecided("live") == []
    assert CreditPolicy.get("refund_reach", "live") == "lot_only"
  end
end
