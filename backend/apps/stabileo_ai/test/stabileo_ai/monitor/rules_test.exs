defmodule StabileoAi.Monitor.RulesTest do
  use ExUnit.Case, async: true

  alias StabileoAi.Monitor.{Outlook, Rules}

  @now ~U[2026-12-30 12:00:00Z]
  @usd 1_000_000
  @quiet %{refused: 0, refusal: nil, troubled: 0, trouble: nil, finished: 40}

  defp state(overrides \\ %{}) do
    Map.merge(
      %{
        now: @now,
        settings: %{
          "levels" => [70, 85, 95],
          "intervention_hours" => 12,
          "spike_micros" => 10 * @usd,
          "spike_factor" => 4,
          "operator" => %{
            "balance" => "unknown",
            "recharge" => "unknown",
            "recharge_threshold_micros" => nil
          }
        },
        cap: %{limit: 250 * @usd, remaining: 200 * @usd},
        key_known?: true,
        key_failure: nil,
        last_ok_at: @now,
        watched_since: DateTime.add(@now, -30, :day),
        outlook: %Outlook{reserve: 20 * @usd, last_hour: 0, usual_hour: 0},
        expires_at: nil,
        balance: 500 * @usd,
        balance_known?: true,
        balance_outlook: %Outlook{reserve: 20 * @usd},
        balance_low_since: nil,
        traffic: @quiet,
        peer: nil
      },
      overrides
    )
  end

  defp operator(state, attrs),
    do: put_in(state.settings["operator"], Map.merge(state.settings["operator"], attrs))

  defp found(state), do: Rules.check(state).conditions
  defp kinds(state), do: state |> found() |> Enum.map(& &1.kind)
  defp find(state, kind), do: Enum.find(found(state), &(&1.kind == kind))

  test "all well: nothing to say and nothing unknown" do
    assert Rules.check(state()) == %{conditions: [], unknown: []}
  end

  test "each level of use, once, by its highest" do
    for {left, level, severity} <- [
          {75, 70, "warning"},
          {37, 85, "warning"},
          {12.4, 95, "critical"},
          {0, 100, "critical"},
          {-2, 100, "critical"}
        ] do
      usage = find(state(%{cap: %{limit: 250 * @usd, remaining: round(left * @usd)}}), "usage")
      assert {left, usage.level, usage.severity} == {left, level, severity}
      assert usage.details["limit_micros"] == 250 * @usd
    end

    assert find(state(%{cap: %{limit: 250 * @usd, remaining: 76 * @usd}}), "usage") == nil
  end

  test "a limit of zero is used up, and a key without a limit has no use to measure" do
    assert find(state(%{cap: %{limit: 0, remaining: 0}}), "usage").level == 100
    assert kinds(state(%{cap: nil})) == []
  end

  test "less than the reserve is critical whatever the percentage used" do
    outlook = %Outlook{reserve: 210 * @usd, last_hour: 0, usual_hour: 0}
    reserve = find(state(%{outlook: outlook}), "reserve")
    assert reserve.severity == "critical"
    assert reserve.details["remaining_micros"] == 200 * @usd
    assert reserve.details["reserve_micros"] == 210 * @usd
    refute "reserve" in kinds(state(%{outlook: outlook, cap: %{limit: 250 * @usd, remaining: 0}}))
  end

  test "running out before the renewal is told, and is critical when there is no time to act" do
    outlook = fn hours, before ->
      %Outlook{
        reserve: @usd,
        hours_left: hours,
        before_reset: before,
        runs_out_at: DateTime.add(@now, round(hours * 3600), :second),
        last_hour: 0,
        usual_hour: 0
      }
    end

    assert find(state(%{outlook: outlook.(60.0, true)}), "projection").severity == "warning"
    assert find(state(%{outlook: outlook.(6.0, true)}), "projection").severity == "critical"
    assert find(state(%{outlook: outlook.(6.0, false)}), "projection") == nil
    assert find(state(%{outlook: outlook.(60.0, nil)}), "projection") == nil
    assert find(state(%{outlook: outlook.(6.0, nil)}), "projection").severity == "critical"
  end

  test "an account without credit is critical even with quota to spare" do
    balance = find(state(%{balance: 0}), "balance")
    assert {balance.severity, balance.level} == {"critical", 2}
    refute "usage" in kinds(state(%{balance: 0}))

    assert find(state(%{balance: 10 * @usd}), "balance").severity == "critical"

    assert %{balance: 10 * @usd}
           |> state()
           |> operator(%{"recharge" => "on"})
           |> find("balance")
           |> Map.fetch!(:severity) == "warning"
  end

  test "without permission to read the balance, what the operator declared counts and nothing is assumed" do
    blind = state(%{balance: nil, balance_known?: false})
    assert Rules.check(blind) == %{conditions: [], unknown: ["balance", "recharge"]}

    assert blind |> operator(%{"balance" => "empty"}) |> find("balance") |> Map.fetch!(:severity) ==
             "critical"

    assert blind |> operator(%{"balance" => "low"}) |> find("balance") |> Map.fetch!(:severity) ==
             "warning"

    assert Rules.check(operator(blind, %{"balance" => "enough"})) == %{
             conditions: [],
             unknown: ["recharge"]
           }
  end

  test "an automatic recharge that did not come in" do
    low = fn minutes ->
      %{balance: 30 * @usd, balance_low_since: DateTime.add(@now, -minutes, :minute)}
      |> state()
      |> operator(%{"recharge" => "on", "recharge_threshold_micros" => 50 * @usd})
    end

    assert find(low.(60), "recharge") == nil
    recharge = find(low.(80), "recharge")
    assert recharge.severity == "critical"
    assert recharge.details["threshold_micros"] == 50 * @usd
    refute "recharge" in kinds(operator(low.(80), %{"recharge" => "off"}))
  end

  test "real requests refused over our account are critical; a few passing failures are not told" do
    refused =
      find(state(%{traffic: %{@quiet | refused: 1, refusal: "account_credits"}}), "refused")

    assert refused.severity == "critical"
    assert refused.details == %{"requests" => 1, "category" => "account_credits"}

    trouble = &state(%{traffic: %{@quiet | troubled: &1, trouble: "timeout", finished: &2}})
    assert kinds(trouble.(4, 4)) == []
    assert kinds(trouble.(5, 40)) == []
    assert kinds(trouble.(5, 9)) == ["provider"]
  end

  test "an authorised raise that is stopped is told, and is critical once it is needed" do
    raise = fn state, reason, needed ->
      find(state(%{raise: %{"state" => state, "reason" => reason, "needed" => needed}}), "raise")
    end

    assert %{severity: "warning", details: %{"reason" => "expired"}} =
             raise.("stopped", "expired", false)

    assert %{severity: "critical", level: 1} = raise.("stopped", "expired", true)
    assert raise.("stopped", "spike", false) == nil
    assert %{severity: "critical"} = raise.("stopped", "spike", true)
    for state <- ["off", "ready", "due"], do: assert(raise.(state, nil, false) == nil)
  end

  test "a failed reading is neither spending nor recovery" do
    failed =
      state(%{
        key_known?: false,
        key_failure: "timeout",
        last_ok_at: DateTime.add(@now, -20, :minute),
        balance_known?: false,
        cap: %{limit: 250 * @usd, remaining: 0}
      })

    assert %{conditions: [stale], unknown: unknown} = Rules.check(failed)
    assert {stale.kind, stale.severity} == {"stale", "warning"}
    assert Enum.sort(unknown) == ~w(balance expiry projection raise recharge reserve spike usage)

    assert find(%{failed | last_ok_at: DateTime.add(@now, -61, :minute)}, "stale").severity ==
             "critical"

    assert kinds(%{failed | last_ok_at: DateTime.add(@now, -14, :minute)}) == []
  end

  test "never read since the monitor started counts from when it started" do
    never =
      state(%{
        key_known?: false,
        last_ok_at: nil,
        watched_since: DateTime.add(@now, -16, :minute)
      })

    assert kinds(never) == ["stale"]
  end

  test "a key OpenRouter refuses is told as that, not as missing readings" do
    refused =
      state(%{
        key_known?: false,
        key_failure: "credential",
        last_ok_at: DateTime.add(@now, -5, :hour)
      })

    assert kinds(refused) == ["credential"]
  end

  test "a spike needs both a sum worth telling and a jump over the usual" do
    spike = &state(%{outlook: %Outlook{reserve: 0, last_hour: &1 * @usd, usual_hour: &2 * @usd}})
    assert kinds(spike.(40, 5)) == ["spike"]
    assert kinds(spike.(40, 11)) == []
    assert kinds(spike.(9, 1)) == []

    assert kinds(state(%{outlook: %Outlook{reserve: 0, last_hour: 40 * @usd, usual_hour: nil}})) ==
             []
  end

  test "a key about to expire, and another environment that stopped answering" do
    assert find(state(%{expires_at: DateTime.add(@now, 10, :day)}), "expiry").severity ==
             "warning"

    assert find(state(%{expires_at: DateTime.add(@now, 2, :day)}), "expiry").severity ==
             "critical"

    assert kinds(state(%{expires_at: DateTime.add(@now, 30, :day)})) == []

    peer = &state(%{peer: %{environment: "staging", since: DateTime.add(@now, -&1, :minute)}})
    assert kinds(peer.(59)) == []
    assert find(peer.(61), "peer").details["environment"] == "staging"
  end
end
