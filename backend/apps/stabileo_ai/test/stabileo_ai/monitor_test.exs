defmodule StabileoAi.MonitorTest do
  use StabileoAi.ConnCase, async: false
  use Oban.Testing, repo: StabileoRepo.Repo

  import ExUnit.CaptureLog
  import Ecto.Query, only: [from: 2]

  alias StabileoAi.{Monitor, ProviderHttpStub, ProviderWorld}
  alias StabileoAi.Monitor.{Alerts, Settings}
  alias StabileoAi.Workers.{AlertDelivery, ProviderMonitor}
  alias StabileoRepo.Schemas.{AiProviderAlert, AiProviderMonitor, AiProviderReading}

  @usd 1_000_000
  @t0 ~U[2026-12-30 12:00:00Z]

  setup do
    ProviderWorld.put_key("sk-or-secret-one")
    ProviderWorld.start()

    on_exit(fn ->
      ProviderWorld.reset_config()
    end)
  end

  defp at(minutes), do: DateTime.add(@t0, minutes, :minute)

  defp tick(minutes) do
    :ok = Monitor.tick(at(minutes))
    ProviderWorld.deliver()
  end

  defp monitor, do: Repo.get_by!(AiProviderMonitor, environment: "test")
  defp open, do: "test" |> Alerts.open() |> Map.new(&{&1.kind, &1})
  defp quietly(fun), do: capture_log([level: :emergency], fun)

  describe "reading" do
    test "keeps what OpenRouter answers of the key and the account, in millionths" do
      tick(0)

      [reading] = Repo.all(AiProviderReading)
      assert reading.environment == "test"
      assert reading.taken_at == @t0
      assert reading.limit_micros == 250 * @usd
      assert reading.remaining_micros == 200_500_000
      assert reading.reset == "monthly"
      assert reading.spent_day_micros == 3_500_000
      assert reading.spent_month_micros == 49_500_000
      assert reading.balance_micros == 600 * @usd
      assert reading.account_spent_micros == 400 * @usd
      assert monitor().last_ok_at == @t0
      assert monitor().failures == 0
    end

    test "each credential goes to its own place and neither is stored" do
      tick(0)

      sent =
        Map.new(
          ProviderHttpStub.requests(),
          &{&1.url |> String.split("/") |> List.last(), &1.headers}
        )

      assert sent["key"]["authorization"] == "Bearer sk-or-secret-one"
      assert sent["credits"]["authorization"] == "Bearer billing-secret"

      stored = inspect({Repo.all(AiProviderReading), monitor()})
      refute stored =~ "sk-or"
      refute stored =~ "billing-secret"
      refute stored =~ "abc...6ed"
    end

    test "every five minutes, however often it is asked, and as often as staff set" do
      for minute <- 0..9, do: tick(minute)
      assert ProviderWorld.readings() == 2

      {:ok, _} = Settings.update(Factory.insert(:admin), %{"sample_minutes" => 2})
      for minute <- 10..14, do: tick(minute)
      assert ProviderWorld.readings() == 5
    end

    test "without a key there is nothing to read" do
      ProviderWorld.put_key(nil)
      assert :ok = Monitor.tick(@t0)
      assert Repo.all(AiProviderMonitor) == []
      assert Monitor.status(@t0).own == nil
    end

    test "a failure backs off, keeps the last figures and says they are old after fifteen minutes" do
      tick(0)
      ProviderWorld.set(key: {:error, :timeout})
      quietly(fn -> for minute <- 1..20, do: tick(minute) end)

      assert Enum.count(Repo.all(AiProviderReading)) == 1
      assert monitor().failure == "timeout"
      assert monitor().last_ok_at == @t0
      assert ProviderWorld.readings() == 1 + 5

      status = Monitor.status(at(20))
      assert status.own.state == "stale"
      assert status.own.spent.month == 49_500_000
      assert open()["stale"].severity == "warning"

      assert [%{title: "Stabileo AI test: aviso", body: "• Hace más de 15 minutos" <> _}] =
               ProviderWorld.messages()
    end

    test "waits as long as OpenRouter asks" do
      ProviderWorld.set(
        key: {:ok, 429, %{"retry-after" => "600"}, %{"error" => %{"code" => 429}}}
      )

      quietly(fn -> for minute <- 0..9, do: tick(minute) end)
      assert ProviderWorld.readings() == 1
      quietly(fn -> Monitor.refresh(at(9)) end)
      assert ProviderWorld.readings() == 1
      quietly(fn -> tick(10) end)
      assert ProviderWorld.readings() == 2
    end

    test "an answer with figures missing is a failure, not a zero" do
      {:ok, 200, headers, %{"data" => data}} = ProviderHttpStub.key()
      ProviderWorld.set(key: {:ok, 200, headers, %{"data" => Map.delete(data, "usage")}})
      quietly(fn -> tick(0) end)

      assert Repo.all(AiProviderReading) == []
      assert monitor().failure == "invalid_answer"
      assert Monitor.status(@t0).own.spent == nil
    end

    test "a new key is noticed, and its lower total is not read as money given back" do
      ProviderWorld.history("test", @t0, 30, 2)
      ProviderWorld.set(key: ProviderWorld.key(250, 200))
      tick(0)
      assert monitor().rotated_at == nil

      ProviderWorld.put_key("sk-or-secret-two")
      ProviderWorld.set(key: ProviderWorld.key(250, 249, %{"usage" => 1}))
      tick(5)

      assert monitor().rotated_at == at(5)
      status = Monitor.status(at(5))
      assert status.own.rotated_at == at(5)
      assert status.own.outlook.rate_micros == 2 * @usd
      assert open() == %{}
    end

    test "old readings are dropped" do
      Repo.insert!(%AiProviderReading{
        environment: "test",
        taken_at: DateTime.add(@t0, -121, :day),
        fingerprint: "x",
        spent_day_micros: 0,
        spent_week_micros: 0,
        spent_month_micros: 0,
        spent_total_micros: 0
      })

      tick(0)
      assert [%{taken_at: @t0}] = Repo.all(AiProviderReading)
    end
  end

  describe "alerts reach someone with the admin site closed" do
    test "each level once, however many readings repeat it" do
      slow = %{"usage" => 1_180}
      ProviderWorld.set(key: ProviderWorld.key(250, 70, slow))
      for minute <- 0..20//5, do: tick(minute)

      assert [%{to: :main, priority: 3, title: "Stabileo AI test: aviso", body: body}] =
               ProviderWorld.messages()

      assert body == "• Se usó el 72 % del límite de USD 250.00. Quedan USD 70.00."
      assert open()["usage"].delivery == "sent"

      ProviderWorld.set(key: ProviderWorld.key(250, 35, slow))
      for minute <- 25..40//5, do: tick(minute)
      assert [_, %{body: "• Se usó el 86 %" <> _}] = ProviderWorld.messages()

      ProviderWorld.set(key: ProviderWorld.key(250, 0, slow))
      for minute <- 45..55//5, do: tick(minute)
      assert [_, _, last] = ProviderWorld.messages()
      assert {last.title, last.priority} == {"Stabileo AI test: crítico", 5}
      assert last.body =~ "El límite de USD 250.00 se agotó"
    end

    test "says when it is over, once, and not while it flickers" do
      ProviderWorld.set(key: ProviderWorld.key(250, 70))
      tick(0)
      ProviderWorld.set(key: ProviderWorld.key(250, 90))
      tick(5)
      assert open()["usage"].status == "open"
      tick(10)
      tick(15)

      assert open() == %{}

      assert [
               _,
               %{
                 title: "Stabileo AI test: recuperado",
                 body: "• Ya pasó: uso del límite",
                 priority: 3
               }
             ] =
               ProviderWorld.messages()

      status = Monitor.status(at(15))
      assert [%{kind: "usage", status: "resolved"}] = status.history
    end

    test "the account runs dry while the key still has quota" do
      ProviderWorld.set(
        key: ProviderWorld.key(250, 249),
        credits: ProviderWorld.credits(1_000, 1_000)
      )

      tick(0)

      assert %{"balance" => %{severity: "critical", level: 2}} = open()
      refute Map.has_key?(open(), "usage")

      assert [%{priority: 5, body: "• La cuenta de OpenRouter se quedó sin saldo" <> _}] =
               ProviderWorld.messages()

      assert Monitor.status(@t0).first_at_risk == "balance"
    end

    test "an automatic recharge that fails is told after the time it can take" do
      {:ok, _} =
        Settings.update(Factory.insert(:admin), %{
          "operator" => %{"recharge" => "on", "recharge_threshold_micros" => 100 * @usd}
        })

      ProviderWorld.set(credits: ProviderWorld.credits(1_000, 920))
      for minute <- 0..75//5, do: tick(minute)
      assert open()["recharge"].severity == "critical"
      assert List.last(ProviderWorld.messages()).body =~ "Revisá el medio de pago"

      ProviderWorld.set(credits: ProviderWorld.credits(1_500, 920))
      for minute <- 80..95//5, do: tick(minute)
      refute Map.has_key?(open(), "recharge")
      assert List.last(ProviderWorld.messages()).title =~ "recuperado"
    end

    test "running out before the renewal is told ahead, with the reserve measured" do
      ProviderWorld.history("test", @t0, 48, 4)
      ProviderWorld.set(key: ProviderWorld.key(1_000, 100, %{"usage" => 1_050}))
      tick(0)

      status = Monitor.status(@t0)
      assert status.own.outlook.rate_micros == 4 * @usd
      assert status.own.outlook.hours_left == 25.0
      assert status.own.outlook.reserve_basis == "measured"
      assert status.own.outlook.reserve_micros == 72 * @usd
      assert %{"projection" => %{severity: "warning"}, "usage" => %{level: 85}} = open()
      assert [%{body: body}] = ProviderWorld.messages()
      assert body =~ "se agota en 25 h, antes de renovarse"
    end

    test "nobody answers a critical alert: it goes to the second topic, once" do
      ProviderWorld.set(key: ProviderWorld.key(250, 0))
      now = DateTime.utc_now() |> DateTime.truncate(:second)
      Monitor.tick(now)
      ProviderWorld.deliver()

      later = &DateTime.add(now, &1, :minute)
      Monitor.tick(later.(20))
      ProviderWorld.deliver()
      assert [%{to: :main}] = ProviderWorld.messages()

      for minute <- 31..60//5 do
        Monitor.tick(later.(minute))
        ProviderWorld.deliver()
      end

      assert [
               %{to: :main},
               %{to: :escalation, title: "Stabileo AI test: crítico, sin respuesta", priority: 5}
             ] =
               ProviderWorld.messages()
    end

    test "one that someone acknowledged is not escalated, unless it gets worse" do
      admin = Factory.insert(:admin)
      ProviderWorld.set(key: ProviderWorld.key(250, 10))
      now = DateTime.utc_now() |> DateTime.truncate(:second)
      Monitor.tick(now)
      ProviderWorld.deliver()

      for alert <- Map.values(open()), do: {:ok, _} = Monitor.acknowledge(alert.id, admin, now)
      Monitor.tick(DateTime.add(now, 45, :minute))
      ProviderWorld.deliver()
      assert Enum.map(ProviderWorld.messages(), & &1.to) == [:main]

      ProviderWorld.set(key: ProviderWorld.key(250, 0))
      Monitor.tick(DateTime.add(now, 50, :minute))
      ProviderWorld.deliver()
      assert open()["usage"].acknowledged_at == nil
      assert [_, %{to: :main, body: "• El límite" <> _}] = ProviderWorld.messages()
    end

    test "a channel that is down is retried, then recorded, escalated and left to the outside service" do
      ProviderWorld.set(key: ProviderWorld.key(250, 0), channel: {:error, :connection})
      :ok = Monitor.tick(@t0)
      ids = Enum.map(Map.values(open()), & &1.id)
      args = %{"event" => "raised", "environment" => "test", "alerts" => ids}
      assert_enqueued(worker: AlertDelivery, args: %{"event" => "raised"})
      beats = ProviderWorld.beats()

      assert {:error, :undelivered} =
               perform_job(AlertDelivery, args, attempt: 1, max_attempts: 5)

      assert open()["usage"].delivery == "pending"

      assert {:error, :undelivered} =
               perform_job(AlertDelivery, args, attempt: 5, max_attempts: 5)

      assert open()["usage"].delivery == "failed"
      assert Monitor.status(@t0).channel.undelivered == true

      :ok = Monitor.tick(at(5))
      assert ProviderWorld.beats() == beats
      assert_enqueued(worker: AlertDelivery, args: %{"event" => "escalated"})

      ProviderWorld.set(channel: {:ok, 200, %{}, %{}})
      assert :ok = perform_job(AlertDelivery, %{args | "event" => "escalated"})
      assert open()["usage"].delivery == "sent"
      :ok = Monitor.tick(at(10))
      assert ProviderWorld.beats() == beats + 1
    end

    test "with no channel nothing is sent, the alert says so, and it goes out once there is one" do
      ProviderWorld.put_config(topic: nil, escalation_topic: nil)
      ProviderWorld.set(key: ProviderWorld.key(250, 0))
      tick(0)
      assert ProviderWorld.messages() == []
      assert open()["usage"].delivery == "off"
      assert Monitor.status(@t0).channel.configured == false

      ProviderWorld.put_config([])
      tick(5)
      assert [%{to: :main}] = ProviderWorld.messages()
      tick(10)
      assert [_only] = ProviderWorld.messages()
    end

    test "what is over before it could be sent is not sent" do
      ProviderWorld.set(key: ProviderWorld.key(250, 70))
      :ok = Monitor.tick(@t0)
      Repo.update_all(AiProviderAlert, set: [status: "resolved"])
      ProviderWorld.deliver()
      assert ProviderWorld.messages() == []
    end

    test "a warning that comes and goes is not told again within hours; a critical one is" do
      ProviderWorld.set(key: ProviderWorld.key(250, 70))
      tick(0)
      ProviderWorld.set(key: ProviderWorld.key(250, 90))
      for minute <- 5..15//5, do: tick(minute)
      assert Enum.count(ProviderWorld.messages()) == 2

      ProviderWorld.set(key: ProviderWorld.key(250, 70))
      tick(20)
      assert open()["usage"].delivery == "quiet"
      assert Enum.count(ProviderWorld.messages()) == 2

      ProviderWorld.set(key: ProviderWorld.key(250, 5))
      tick(25)
      assert Enum.count(ProviderWorld.messages()) == 3
    end

    test "no secret, key name nor address of the channel is in what is sent" do
      ProviderWorld.set(key: ProviderWorld.key(250, 0), credits: ProviderWorld.credits(10, 10))
      tick(0)
      sent = inspect(ProviderWorld.messages())

      for secret <- ["sk-or", "billing-secret", "ntfy-secret", "test-topic", "abc...6ed"],
          do: refute(sent =~ secret)
    end
  end

  describe "refusals of real requests" do
    test "are looked at right away and told by their cause" do
      ProviderWorld.ai_request(at: DateTime.add(@t0, -2, :hour))

      for second <- 1..3 do
        ProviderWorld.ai_request(
          status: "failed",
          failure: "account_credits",
          at: DateTime.add(@t0, -second, :second)
        )
      end

      :ok = Monitor.refresh(@t0)
      ProviderWorld.deliver()

      assert %{"refused" => %{severity: "critical", details: %{"requests" => 3}}} = open()
      assert [%{body: body}] = ProviderWorld.messages()
      assert body == "• OpenRouter rechazó 3 pedidos por nuestra cuenta: cuenta sin saldo."

      own = Monitor.status(@t0).own
      assert own.state == "ok"
      assert own.inference.last_success_at == DateTime.add(@t0, -2, :hour)
      assert own.inference.failures_day == %{"account_credits" => 3}
    end

    test "are over when a later request is answered, not when one from before ends" do
      ProviderWorld.ai_request(status: "failed", failure: "key_limit", at: at(-5))
      slow = ProviderWorld.ai_request(at: at(-10))

      Repo.update_all(from(r in StabileoRepo.Schemas.AiRequest, where: r.id == ^slow.id),
        set: [finished_at: at(-1)]
      )

      tick(0)
      assert Map.has_key?(open(), "refused")

      ProviderWorld.ai_request(at: at(2))
      for minute <- 5..15//5, do: tick(minute)
      refute Map.has_key?(open(), "refused")
    end

    test "within seconds of a reading only the alerts are reviewed" do
      tick(0)

      ProviderWorld.ai_request(
        status: "failed",
        failure: "key_limit",
        at: DateTime.add(@t0, 5, :second)
      )

      :ok = Monitor.refresh(DateTime.add(@t0, 6, :second))
      assert ProviderWorld.readings() == 1
      assert Map.has_key?(open(), "refused")
    end

    test "many at once queue one look" do
      for _ <- 1..5, do: assert(:ok = Monitor.refused())
      assert [%{args: %{"now" => true}}] = all_enqueued(worker: ProviderMonitor)
      assert :ok = perform_job(ProviderMonitor, %{"now" => true})
      assert ProviderWorld.readings() == 1
    end
  end

  describe "the outside heartbeat" do
    test "beats with each good reading and stops when the figures are old" do
      for minute <- 0..10//5, do: tick(minute)
      assert ProviderWorld.beats() == 3

      ProviderWorld.set(key: {:error, :connection})
      quietly(fn -> for minute <- 11..60, do: tick(minute) end)
      assert ProviderWorld.beats() == 7
      beats = ProviderWorld.beats()
      quietly(fn -> for minute <- 61..90, do: tick(minute) end)
      assert ProviderWorld.beats() == beats
    end

    test "goes nowhere without an https address" do
      ProviderWorld.put_config(heartbeat_url: "http://beat.test/abc")
      tick(0)
      assert ProviderWorld.beats() == 0
    end
  end

  describe "what the admin site is told" do
    test "OpenRouter's figures beside what Stabileo recorded, with what is still to come" do
      ProviderWorld.ai_request(
        at: at(-60),
        cost_status: "reported",
        provider_cost_micros: 3 * @usd
      )

      ProviderWorld.ai_request(at: at(-50), status: "cancelled", cost_status: "pending")
      ProviderWorld.ai_request(at: at(-40), status: "failed", cost_status: "missing")

      ProviderWorld.ai_request(
        at: at(-60 * 24),
        cost_status: "fetched",
        provider_cost_micros: 10 * @usd
      )

      tick(0)

      own = Monitor.status(@t0).own
      assert own.spent.day == 3_500_000
      assert own.recorded.day == %{micros: 3 * @usd, pending: 1, missing: 1}
      assert own.recorded.month == %{micros: 13 * @usd, pending: 1, missing: 1}
    end

    test "a budget of the organization under the key's own limit is the one that counts" do
      ProviderWorld.set(
        key:
          ProviderHttpStub.key(%{
            "effective_budget" =>
              ProviderHttpStub.budget(%{
                "scope" => "workspace",
                "limit_usd" => 60,
                "remaining_usd" => 6
              })
          })
      )

      tick(0)
      own = Monitor.status(@t0).own
      assert own.limit.scope == "workspace"
      assert own.limit.remaining_micros == 6 * @usd
      assert own.limit.used_percent == 90.0
      assert own.key_limit.limit_micros == 250 * @usd
      assert open()["usage"].level == 85
    end

    test "without permission to read the balance it is unavailable, never zero, and coverage stays incomplete" do
      ProviderWorld.set(credits: {:ok, 403, %{}, %{"error" => %{"code" => 403}}})
      tick(0)

      status = Monitor.status(@t0)
      assert status.account.state == "unavailable"
      assert status.account.balance_micros == nil
      assert status.account.failure == "forbidden"
      refute Map.has_key?(open(), "balance")
      assert %{key: "balance", met: false} in status.coverage

      {:ok, _} =
        Settings.update(Factory.insert(:admin), %{"operator" => %{"balance" => "enough"}}, @t0)

      assert %{key: "balance", met: true} in Monitor.status(@t0).coverage
      assert %{key: "balance", met: false} in Monitor.status(DateTime.add(@t0, 8, :day)).coverage
      assert Monitor.status(@t0).account.state == "declared"
    end

    test "coverage is what was measured, configured and confirmed" do
      tick(0)
      met = for %{key: key, met: true} <- Monitor.status(@t0).coverage, do: key
      assert met == ~w(limit reserve balance channel escalation heartbeat)

      {:ok, channel} = Monitor.test_channel(@t0)
      assert channel.delivered_at == "2026-12-30T12:00:00Z"
      assert %{key: "channel_tested", met: true} in Monitor.status(@t0).coverage

      assert [%{to: :main, title: "Stabileo AI test: prueba"}, %{to: :escalation}] =
               ProviderWorld.messages()
    end

    test "a test that does not go out is not taken for one that did" do
      ProviderWorld.set(channel: {:ok, 500, %{}, nil})
      assert {:error, :ai_channel_failed} = Monitor.test_channel(@t0)
      assert Monitor.status(@t0).channel.tested_at == "2026-12-30T12:00:00Z"
      assert Monitor.status(@t0).channel.delivered_at == nil

      ProviderWorld.put_config(topic: nil, escalation_topic: nil)
      assert {:error, :ai_channel_not_configured} = Monitor.test_channel(@t0)
    end

    test "nothing is sent in the clear, and a message opens the page it is about" do
      ProviderWorld.put_config(server: "http://ntfy.test")
      assert {:error, :ai_channel_not_configured} = Monitor.test_channel(@t0)
      refute Monitor.status(@t0).channel.configured
      assert ProviderWorld.messages() == []

      ProviderWorld.put_config(server: "https://ntfy.test", admin_url: "https://admin.test")
      assert {:ok, _channel} = Monitor.test_channel(@t0)

      assert Enum.map(ProviderWorld.messages(), & &1.link) == [
               "https://admin.test/openrouter",
               "https://admin.test/openrouter"
             ]
    end
  end

  describe "staging, seen from production" do
    @peer [peer_url: "https://staging.test/metrics", peer_token: "read-only-token"]

    defp staging_card do
      ProviderWorld.in_environment("staging", fn ->
        ProviderWorld.set(key: ProviderWorld.key(50, 20))
        :ok = Monitor.tick(@t0)
        {:ok, card} = Monitor.metrics(@t0)
        card |> Jason.encode!() |> Jason.decode!()
      end)
    end

    test "shows its figures without mixing them with production's" do
      card = staging_card()
      ProviderWorld.put_config(@peer)

      ProviderWorld.set(
        key: ProviderWorld.key(250, 200),
        staging: {:ok, 200, %{}, %{"data" => card}}
      )

      ProviderWorld.in_environment("prod", fn ->
        :ok = Monitor.tick(@t0)
        status = Monitor.status(@t0)
        assert status.environment == "production"
        assert status.own.environment == "production"
        assert status.own.limit.limit_micros == 250 * @usd
        assert status.peer.state == "ok"
        assert status.peer.card["environment"] == "staging"
        assert status.peer.card["limit"]["limit_micros"] == 50 * @usd
        assert %{key: "staging", met: true} in status.coverage
      end)

      [request] =
        Enum.filter(ProviderHttpStub.requests(), &(&1.url == "https://staging.test/metrics"))

      assert request.method == :get
      assert request.headers == %{"authorization" => "Bearer read-only-token"}
      assert request.body == nil
    end

    test "that does not answer leaves production's figures alone, is shown as old and told after an hour" do
      ProviderWorld.put_config(@peer)

      ProviderWorld.in_environment("prod", fn ->
        now = DateTime.utc_now() |> DateTime.truncate(:second)
        for minute <- 0..65//5, do: Monitor.tick(DateTime.add(now, minute, :minute))
        status = Monitor.status(DateTime.add(now, 65, :minute))
        assert status.own.state == "ok"
        assert status.peer.state == "stale"
        assert status.peer.card == nil
        assert Enum.map(status.alerts, & &1.kind) == ["peer"]
      end)
    end

    test "that answers as another environment, or with something else inside, is refused" do
      card = staging_card()
      ProviderWorld.put_config(@peer)

      ProviderWorld.in_environment("prod", fn ->
        for bad <- [
              %{card | "environment" => "production"},
              Map.delete(card, "spent"),
              put_in(card["limit"]["remaining_micros"], "20"),
              put_in(card["alerts"], [%{"kind" => "<script>"}])
            ] do
          ProviderWorld.set(staging: {:ok, 200, %{}, %{"data" => bad}})
          Monitor.refresh(at(System.unique_integer([:positive, :monotonic])))
          assert Repo.get_by!(AiProviderMonitor, environment: "staging").snapshot == nil

          assert Repo.get_by!(AiProviderMonitor, environment: "staging").failure ==
                   "invalid_answer"
        end

        extra = Map.put(card, "secret", "sk-or-leak")
        ProviderWorld.set(staging: {:ok, 200, %{}, %{"data" => extra}})
        Monitor.refresh(at(System.unique_integer([:positive, :monotonic]) + 100))
        snapshot = Repo.get_by!(AiProviderMonitor, environment: "staging").snapshot
        assert snapshot["environment"] == "staging"
        refute Map.has_key?(snapshot, "secret")
      end)
    end

    test "is not looked for from staging, nor over plain http" do
      ProviderWorld.put_config(@peer)
      ProviderWorld.in_environment("staging", fn -> tick(0) end)
      assert Repo.get_by!(AiProviderMonitor, environment: "staging").snapshot == nil

      ProviderWorld.put_config(peer_url: "http://staging.test/metrics", peer_token: "t")

      ProviderWorld.in_environment("prod", fn ->
        tick(0)
        assert Monitor.status(@t0).peer.state == "not_connected"
      end)

      refute Enum.any?(ProviderHttpStub.requests(), &(&1.url =~ "staging.test"))
    end
  end
end
