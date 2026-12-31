defmodule StabileoAi.LimitsConcurrencyTest do
  use ExUnit.Case, async: false

  import Ecto.Query, only: [from: 2]

  alias Ecto.Adapters.SQL.Sandbox
  alias StabileoAi.{Limits, Monitor, OpenRouterSim, ProviderHttpStub, ProviderWorld}
  alias StabileoAi.Limits.Raise
  alias StabileoAi.ProviderFailure
  alias StabileoAuth.Sessions
  alias StabileoRepo.{Factory, Repo, SystemSettings}

  alias StabileoRepo.Schemas.{
    Account,
    AdminAction,
    AdminAllowedEmail,
    AiLimitChange,
    AiProviderAlert,
    AiProviderMonitor,
    AiProviderReading,
    Session
  }

  @usd 1_000_000
  @email "limits-race@example.com"

  setup do
    Sandbox.mode(Repo, :auto)
    ProviderWorld.put_key("sk-or-secret-one")
    ProviderWorld.put_config([])
    OpenRouterSim.put_config(admins: @email)
    clean()
    sim = start_supervised!({OpenRouterSim, limit: 250, used: 200})

    ProviderHttpStub.stub_everywhere(fn request ->
      ProviderWorld.answer_with(sim, request, %{
        credits: ProviderWorld.credits(1_000, 400),
        channel: {:ok, 200, %{}, %{}},
        heartbeat: {:error, :connection}
      })
    end)

    on_exit(fn ->
      ProviderHttpStub.clear_everywhere()
      ProviderWorld.reset_config()
      OpenRouterSim.reset_config()
      Sandbox.mode(Repo, :auto)
      clean()
      Sandbox.mode(Repo, :manual)
    end)

    admin = Factory.insert(:admin, email: @email)
    {:ok, session} = Sessions.create_session(admin)
    %{sim: sim, admin: admin, session: session.id}
  end

  defp clean do
    for schema <- [AiLimitChange, AiProviderAlert, AiProviderReading, AiProviderMonitor],
        do: Repo.delete_all(schema)

    ids = Repo.all(from(a in Account, where: a.email == ^@email, select: a.id))
    Repo.delete_all(from(a in AdminAction, where: a.admin_id in ^ids))
    Repo.delete_all(from(s in Session, where: s.account_id in ^ids))
    Repo.delete_all(from(a in Account, where: a.id in ^ids))
    Repo.delete_all(from(e in AdminAllowedEmail, where: e.email == ^@email))
    Repo.delete_all(from(j in Oban.Job, where: j.queue == "ai_monitor"))
    for key <- ["ai_limit_raise", "ai_provider_monitor"], do: SystemSettings.delete(key)
  end

  defp together(count, fun),
    do: 1..count |> Enum.map(&Task.async(fn -> fun.(&1) end)) |> Task.await_many(30_000)

  test "two people at once: one change is sent and the other is told", ctx do
    results =
      together(6, fn i ->
        Limits.change(ctx.admin, ctx.session, %{
          "environment" => "test",
          "currency" => "usd",
          "expected_limit_micros" => 250 * @usd,
          "limit_micros" => (300 + i) * @usd
        })
      end)

    assert [{:ok, %{status: "confirmed", requested_micros: made}}] =
             Enum.filter(results, &match?({:ok, _}, &1))

    assert Enum.all?(
             results -- [{:ok, elem(Enum.find(results, &match?({:ok, _}, &1)), 1)}],
             &(&1 in [{:error, :ai_limit_busy}, {:error, :ai_limit_changed}])
           )

    assert length(OpenRouterSim.changes(ctx.sim)) == 1
    assert OpenRouterSim.limit(ctx.sim) * @usd == made
  end

  test "requests refused together raise the limit once, and all of them find room", ctx do
    ProviderWorld.in_environment("production", fn ->
      now = DateTime.utc_now() |> DateTime.truncate(:second)
      ProviderWorld.history("production", now, 48, 0.5, 1_200)

      {:ok, _} = SystemSettings.set("ai_provider_monitor", %{"spike_micros" => 1_000 * @usd})
      :ok = Monitor.tick(now)

      {:ok, _policy} =
        Raise.authorize(ctx.admin, ctx.session, %{
          "environment" => "production",
          "trigger_micros" => 30 * @usd,
          "step_micros" => 50 * @usd,
          "period_cap_micros" => 200 * @usd,
          "expires_at" => now |> DateTime.add(10, :day) |> DateTime.to_iso8601()
        })

      OpenRouterSim.set(ctx.sim, used: 250)
      refusal = %ProviderFailure{category: "key_limit"}

      assert together(6, fn _i -> StabileoAi.Recovery.recovered?(refusal, 300) end) ==
               List.duplicate(true, 6)

      assert OpenRouterSim.changes(ctx.sim) == [%{limit: 300}]
      assert [%{status: "confirmed"}] = Repo.all(AiLimitChange)
    end)
  end

  test "servers that sample together raise it once", ctx do
    ProviderWorld.in_environment("production", fn ->
      now = DateTime.utc_now() |> DateTime.truncate(:second)
      ProviderWorld.history("production", now, 48, 0.5, 1_200)
      {:ok, _} = SystemSettings.set("ai_provider_monitor", %{"spike_micros" => 1_000 * @usd})
      :ok = Monitor.tick(now)

      {:ok, _policy} =
        Raise.authorize(ctx.admin, ctx.session, %{
          "environment" => "production",
          "trigger_micros" => 30 * @usd,
          "step_micros" => 50 * @usd,
          "period_cap_micros" => 200 * @usd,
          "expires_at" => now |> DateTime.add(10, :day) |> DateTime.to_iso8601()
        })

      OpenRouterSim.set(ctx.sim, used: 230)
      later = DateTime.add(now, 5, :minute)

      together(6, fn i ->
        if rem(i, 2) == 0, do: Monitor.tick(later), else: Raise.consider(later)
      end)

      assert OpenRouterSim.limit(ctx.sim) == 300
      assert length(OpenRouterSim.changes(ctx.sim)) == 1
    end)
  end
end
