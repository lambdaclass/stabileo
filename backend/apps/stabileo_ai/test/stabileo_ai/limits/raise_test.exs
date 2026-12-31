defmodule StabileoAi.Limits.RaiseTest do
  use StabileoAi.ConnCase, async: false
  use Oban.Testing, repo: StabileoRepo.Repo

  import Ecto.Query, only: [from: 2]

  alias StabileoAi.{Limits, Monitor, OpenRouterSim, ProviderKey, ProviderWorld}
  alias StabileoAi.Limits.Raise
  alias StabileoAi.Monitor.{Messages, Overview}
  alias StabileoAi.Workers.ProviderMonitor
  alias StabileoAuth.Sessions
  alias StabileoRepo.Schemas.{AdminAction, AiLimitChange, AiProviderAlert}
  alias StabileoRepo.SystemSettings

  @usd 1_000_000
  @t0 ~U[2026-12-30 12:00:00Z]

  setup do
    ProviderWorld.put_key("sk-or-secret-one")
    ProviderWorld.start()
    ProviderWorld.set(credits: ProviderWorld.credits(1_000, 400))
    OpenRouterSim.put_config()
    sim = start_supervised!({OpenRouterSim, limit: 250, used: 200})
    ProviderWorld.simulate(sim)

    on_exit(fn ->
      ProviderWorld.reset_config()
      OpenRouterSim.reset_config()
    end)

    admin = Factory.insert(:admin)
    {:ok, session} = Sessions.create_session(admin)

    Repo.update_all(from(s in StabileoRepo.Schemas.Session, where: s.id == ^session.id),
      set: [authenticated_at: @t0]
    )

    ProviderWorld.history("production", @t0, 48, 0.5, 1_200)
    spike_from(1_000)
    %{sim: sim, admin: admin, session: session.id}
  end

  defp spike_from(dollars),
    do: {:ok, _} = SystemSettings.set("ai_provider_monitor", %{"spike_micros" => dollars * @usd})

  defp production(fun), do: ProviderWorld.in_environment("production", fun)
  defp later(minutes), do: DateTime.add(@t0, minutes, :minute)

  defp terms(changes \\ %{}) do
    Map.merge(
      %{
        "environment" => "production",
        "trigger_micros" => 30 * @usd,
        "step_micros" => 50 * @usd,
        "period_cap_micros" => 100 * @usd,
        "expires_at" => "2027-01-20T00:00:00Z"
      },
      changes
    )
  end

  defp authorize(ctx, changes \\ %{}) do
    :ok = Monitor.tick(@t0)
    Raise.authorize(ctx.admin, ctx.session, terms(changes), @t0)
  end

  defp raises,
    do:
      Repo.all(
        from(c in AiLimitChange, where: c.origin == "automatic", order_by: c.requested_micros)
      )

  defp alert, do: Repo.get_by(AiProviderAlert, kind: "raise", status: "open")

  test "is off until a person authorises it, and then raises before the limit runs out", ctx do
    production(fn ->
      OpenRouterSim.set(ctx.sim, used: 245)
      :ok = Monitor.tick(@t0)
      assert raises() == []
      assert OpenRouterSim.changes(ctx.sim) == []

      OpenRouterSim.set(ctx.sim, used: 200)
      assert {:ok, _policy} = Raise.authorize(ctx.admin, ctx.session, terms(), @t0)

      :ok = Monitor.tick(later(5))
      assert raises() == []

      OpenRouterSim.set(ctx.sim, used: 221)
      :ok = Monitor.tick(later(10))

      assert [%{status: "confirmed", previous_micros: 250_000_000, admin_id: nil}] = raises()
      assert OpenRouterSim.changes(ctx.sim) == [%{limit: 300}]
      status = Monitor.status(later(10))
      assert status.own.limit.remaining_micros == 79 * @usd
      assert status.limits.raise["state"] == "ready"
      assert status.limits.raise["raised_micros"] == 50 * @usd

      ProviderWorld.deliver()
      assert %{body: body} = Enum.find(ProviderWorld.messages(), &(&1.title =~ "ampliado"))
      assert body =~ "de USD 250.00 a USD 300.00"
      assert body =~ "Van USD 50.00"

      assert [%{action: "ai.limit_raise", details: %{"step_micros" => 50_000_000}}] =
               Repo.all(AdminAction)
    end)
  end

  test "stops at the period's cap, says so, and starts again with the next period", ctx do
    production(fn ->
      assert {:ok, _policy} = authorize(ctx)

      for {used, minute} <- [{225, 5}, {275, 10}, {325, 15}, {330, 20}] do
        OpenRouterSim.set(ctx.sim, used: used)
        :ok = Monitor.tick(later(minute))
      end

      assert Enum.map(raises(), & &1.requested_micros) == [300 * @usd, 350 * @usd]
      assert OpenRouterSim.limit(ctx.sim) == 350

      assert %{severity: "critical", level: 1, details: %{"reason" => "period_cap"}} = alert()

      january = ~U[2027-01-02 12:00:00Z]
      ProviderWorld.history("production", january, 48, 0.5, 1_400)
      OpenRouterSim.set(ctx.sim, used: 325)
      :ok = Monitor.tick(january)

      assert %{status: "confirmed", requested_micros: 400_000_000, period_on: ~D[2027-01-01]} =
               List.last(raises())
    end)
  end

  test "stops when somebody changes the limit at OpenRouter, and follows one made here", ctx do
    production(fn ->
      assert {:ok, _policy} = authorize(ctx)

      {:ok, %{status: "confirmed"}} =
        Limits.change(
          ctx.admin,
          ctx.session,
          %{
            "environment" => "production",
            "currency" => "usd",
            "expected_limit_micros" => 250 * @usd,
            "limit_micros" => 260 * @usd
          },
          @t0
        )

      OpenRouterSim.set(ctx.sim, used: 235)
      :ok = Monitor.tick(later(5))
      assert [%{previous_micros: 260_000_000, requested_micros: 310_000_000}] = raises()

      OpenRouterSim.set(ctx.sim, limit: 305, used: 300)
      :ok = Monitor.tick(later(10))
      assert length(raises()) == 1
      assert OpenRouterSim.limit(ctx.sim) == 305
      assert %{severity: "critical", details: %{"reason" => "changed_by_hand"}} = alert()
    end)
  end

  test "one made for a waiting request is not taken for a change by hand before it is read",
       ctx do
    production(fn ->
      assert {:ok, _policy} = authorize(ctx)
      OpenRouterSim.set(ctx.sim, used: 250)
      {:ok, exhausted} = ProviderKey.fetch()

      assert Raise.rescue_request(exhausted, later(3))
      assert OpenRouterSim.limit(ctx.sim) == 300

      assert %{"state" => "ready", "reason" => nil} = Overview.read(later(3)).limits.raise
      assert Raise.consider(later(3)) == :rest

      assert [job] = all_enqueued(worker: ProviderMonitor, args: %{"raised" => true})
      assert :ok = perform_job(ProviderMonitor, job.args)

      assert %{limit_micros: 300_000_000, remaining_micros: 50_000_000} =
               Overview.read(later(3)).own.limit

      assert length(raises()) == 1
      assert alert() == nil
    end)
  end

  test "does not pay for spending out of the ordinary: a person decides", ctx do
    production(fn ->
      assert {:ok, _policy} = authorize(ctx)
      spike_from(10)
      OpenRouterSim.set(ctx.sim, used: 225)
      :ok = Monitor.tick(later(5))
      assert raises() == []
      assert %{severity: "critical", details: %{"reason" => "spike"}} = alert()
    end)
  end

  test "one that could not be made is told, waits an hour, and is not insisted on", ctx do
    production(fn ->
      assert {:ok, _policy} = authorize(ctx)
      OpenRouterSim.set(ctx.sim, used: 230, mode: {:refuses, 403})
      for minute <- [5, 10, 15], do: :ok = Monitor.tick(later(minute))
      assert [%{status: "failed", failure: "credential"}] = raises()
      assert length(OpenRouterSim.changes(ctx.sim)) == 1
      assert %{details: %{"reason" => "last_failed"}} = alert()

      ProviderWorld.deliver()

      assert Enum.any?(
               ProviderWorld.messages(),
               &(&1.title =~ "sin cambiar" and &1.priority == 5)
             )

      OpenRouterSim.set(ctx.sim, mode: :works)
      :ok = Monitor.tick(later(70))
      assert OpenRouterSim.limit(ctx.sim) == 300
    end)
  end

  test "one whose answer was lost counts against the cap and is not sent twice", ctx do
    production(fn ->
      assert {:ok, _policy} = authorize(ctx, %{"period_cap_micros" => 50 * @usd})
      OpenRouterSim.set(ctx.sim, used: 230, mode: :not_made)
      :ok = Monitor.tick(later(5))
      assert [%{status: "uncertain"}] = raises()
      assert Raise.raised(~D[2026-12-01]) == 50 * @usd
      :ok = Monitor.tick(later(6))
      assert length(OpenRouterSim.changes(ctx.sim)) == 1
    end)
  end

  test "can be turned off by whoever may change limits, without signing in again", ctx do
    production(fn ->
      assert {:ok, _policy} = authorize(ctx)
      stranger = Factory.insert(:admin, email: "stranger@example.com")
      assert {:error, :ai_limit_not_allowed} = Raise.stop(stranger)
      assert Raise.policy()["enabled"]
      assert {:ok, %{"enabled" => false}} = Raise.stop(ctx.admin)
      OpenRouterSim.set(ctx.sim, used: 249)
      :ok = Monitor.tick(later(5))
      assert raises() == []
      assert alert() == nil
      assert Monitor.status(later(5)).limits.raise["state"] == "off"
    end)
  end

  describe "authorising it" do
    test "takes the permission, a fresh sign-in, production and the server's own switch", ctx do
      production(fn ->
        stranger = Factory.insert(:admin, email: "stranger@example.com")
        :ok = Monitor.tick(@t0)

        assert {:error, :ai_limit_not_allowed} =
                 Raise.authorize(stranger, ctx.session, terms(), @t0)

        assert {:error, :reauthenticate} =
                 Raise.authorize(ctx.admin, ctx.session, terms(), later(16))

        OpenRouterSim.put_config(auto_raise: nil)

        assert {:error, {:ai_raise_blocked, :not_allowed}} =
                 Raise.authorize(ctx.admin, ctx.session, terms(), @t0)
      end)

      ProviderWorld.in_environment("staging", fn ->
        :ok = Monitor.tick(@t0)

        assert {:error, {:ai_raise_blocked, :not_allowed}} =
                 Raise.authorize(
                   ctx.admin,
                   ctx.session,
                   terms(%{"environment" => "staging"}),
                   @t0
                 )
      end)

      refute Raise.policy()["enabled"]
    end

    test "refuses terms that do not add up", ctx do
      production(fn ->
        for {field, value} <- [
              {"trigger_micros", 0},
              {"trigger_micros", 1.5},
              {"step_micros", nil},
              {"step_micros", 1_000_001},
              {"period_cap_micros", 10 * @usd},
              {"expires_at", "2026-12-30T12:00:00Z"},
              {"expires_at", "2027-05-01T00:00:00Z"},
              {"expires_at", nil},
              {"environment", "staging"}
            ] do
          assert {:error, {:validation, errors}} = authorize(ctx, %{field => value})
          assert Map.keys(errors) == [field], "#{field} #{inspect(value)}"
        end
      end)
    end

    test "refuses while something would stop it, naming what", ctx do
      production(fn ->
        ProviderWorld.set(credits: {:error, :timeout})
        assert {:error, {:ai_raise_blocked, :balance_unknown}} = authorize(ctx)
      end)
    end
  end

  describe "judge/2" do
    @policy %{
      "enabled" => true,
      "trigger_micros" => 30 * @usd,
      "step_micros" => 50 * @usd,
      "period_cap_micros" => 100 * @usd,
      "expires_at" => "2027-01-20T00:00:00Z",
      "baseline_micros" => 250 * @usd,
      "fingerprint" => "AA"
    }
    @facts %{
      now: @t0,
      known?: true,
      possible?: true,
      failed?: false,
      spiking?: false,
      limit: 250 * @usd,
      remaining: 29 * @usd,
      reset: "monthly",
      scope: "key_limit",
      balance: 600 * @usd,
      usual_hour: 500_000,
      fingerprint: "AA",
      maximum: 500 * @usd,
      raised: 0
    }

    defp judged(changes), do: Raise.judge(@policy, Map.merge(@facts, Map.new(changes)))

    test "raises by the step under the trigger, and rests at it" do
      assert judged([]) == {:due, 300 * @usd}
      assert judged(remaining: 0) == {:due, 300 * @usd}
      assert judged(remaining: 30 * @usd) == :ready
    end

    test "stops for each thing that is not as authorised" do
      stops = [
        not_allowed: [possible?: false],
        expired: [now: ~U[2027-01-20 00:00:00Z]],
        unread: [known?: false],
        unread: [limit: nil, remaining: nil],
        key_changed: [fingerprint: "BB"],
        changed_by_hand: [limit: 251 * @usd],
        no_period: [reset: nil],
        other_budget: [scope: "workspace"],
        last_failed: [failed?: true],
        balance_unknown: [balance: nil],
        balance_short: [balance: 78 * @usd],
        balance_short: [balance: 0],
        no_history: [usual_hour: nil],
        spike: [spiking?: true],
        period_cap: [raised: 60 * @usd],
        authorised_maximum: [maximum: 299 * @usd]
      ]

      for {reason, changes} <- stops, do: assert(judged(changes) == {:stopped, reason})

      covered = stops |> Keyword.keys() |> Enum.uniq() |> Enum.map(&to_string/1)
      assert Enum.sort(covered) == Enum.sort(Raise.reasons())
      assert Enum.sort(Messages.stops()) == Enum.sort(Raise.reasons())
    end

    test "allows exactly what was authorised" do
      assert {:due, _} = judged(raised: 50 * @usd)
      assert {:due, _} = judged(maximum: 300 * @usd)
      assert {:due, _} = judged(balance: 79 * @usd)
    end
  end

  test "periods start as OpenRouter counts them" do
    assert Raise.period_on("daily", ~U[2026-12-30 23:59:59Z]) == ~D[2026-12-30]
    assert Raise.period_on("weekly", ~U[2027-01-03 23:59:59Z]) == ~D[2026-12-28]
    assert Raise.period_on("weekly", ~U[2027-01-04 00:00:00Z]) == ~D[2027-01-04]
    assert Raise.period_on("monthly", ~U[2026-12-31 23:59:59Z]) == ~D[2026-12-01]
    assert Raise.period_on(nil, @t0) == nil
  end
end
