defmodule StabileoPrivacy.DeadlinesTest do
  use ExUnit.Case, async: true

  alias StabileoPrivacy.Deadlines

  test "five business days from a Friday skip the weekend and Christmas, ending in Buenos Aires time" do
    assert Deadlines.default_due("erasure", ~U[2026-12-18 10:22:00Z]) == ~U[2026-12-29 02:59:59Z]
  end

  test "a request at 23:00 in Buenos Aires counts from that day, not the UTC one" do
    assert Deadlines.default_due("objection", ~U[2026-12-22 02:30:00Z]) ==
             Deadlines.default_due("objection", ~U[2026-12-21 15:00:00Z])
  end

  test "access is ten calendar days, cancellation and withdrawal seventy-two hours" do
    t = ~U[2026-12-18 10:00:00Z]
    assert Deadlines.default_due("access", t) == ~U[2026-12-28 10:00:00Z]
    assert Deadlines.default_due("cancellation", t) == ~U[2026-12-21 10:00:00Z]
    assert Deadlines.default_due("withdrawal", t) == ~U[2026-12-21 10:00:00Z]
  end

  test "fixed-date holidays are not business days" do
    refute Deadlines.business_day?(~D[2027-05-25])
    refute Deadlines.business_day?(~D[2027-07-10])
    assert Deadlines.business_day?(~D[2027-07-12])
  end
end
