defmodule StabileoAi.MonitorConcurrencyTest do
  use ExUnit.Case, async: false

  import Ecto.Query, only: [from: 2]

  alias Ecto.Adapters.SQL.Sandbox
  alias StabileoAi.{Monitor, ProviderHttpStub, ProviderWorld}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{AiProviderAlert, AiProviderMonitor, AiProviderReading}

  setup do
    Sandbox.mode(Repo, :auto)
    ProviderWorld.put_key("sk-or-secret-one")
    ProviderWorld.put_config([])
    clean()

    on_exit(fn ->
      ProviderHttpStub.clear_everywhere()
      ProviderWorld.reset_config()
      Sandbox.mode(Repo, :auto)
      clean()
      Sandbox.mode(Repo, :manual)
    end)
  end

  defp clean do
    for schema <- [AiProviderAlert, AiProviderReading, AiProviderMonitor],
        do: Repo.delete_all(schema)

    Repo.delete_all(from(j in Oban.Job, where: j.queue == "ai_monitor"))
  end

  test "two servers at the same minute: one reading, one alert and one message" do
    test = self()

    ProviderHttpStub.stub_everywhere(fn %{url: url} ->
      send(test, {:asked, url |> String.split("/") |> List.last()})

      if String.ends_with?(url, "/key"),
        do: ProviderWorld.key(250, 0),
        else: {:error, :connection}
    end)

    now = ~U[2026-12-30 12:00:00Z]

    1..8
    |> Enum.map(fn _ -> Task.async(fn -> Monitor.tick(now) end) end)
    |> Task.await_many(15_000)

    assert [%{remaining_micros: 0}] = Repo.all(AiProviderReading)
    assert [%{environment: "test"}] = Repo.all(AiProviderMonitor)
    assert_received {:asked, "key"}
    refute_received {:asked, "key"}

    alerts = Repo.all(AiProviderAlert)
    assert Enum.map(alerts, & &1.kind) == ["usage"]

    assert [%{args: %{"event" => "raised"}}] =
             Repo.all(from(j in Oban.Job, where: j.queue == "ai_monitor"))
  end

  test "reviews that race do not open an alert twice, nor escalate it twice" do
    ProviderHttpStub.stub_everywhere(fn %{url: url} ->
      if String.ends_with?(url, "/key"),
        do: ProviderWorld.key(250, 0),
        else: {:error, :connection}
    end)

    now = ~U[2026-12-30 12:00:00Z]
    :ok = Monitor.tick(now)
    Repo.update_all(AiProviderAlert, set: [delivery: "sent", notified_at: now])
    for minute <- 10..30//10, do: Monitor.tick(DateTime.add(now, minute, :minute))
    later = DateTime.add(now, 40, :minute)

    1..8
    |> Enum.map(fn i ->
      Task.async(fn ->
        if rem(i, 2) == 0, do: Monitor.tick(later), else: Monitor.refresh(later)
      end)
    end)
    |> Task.await_many(15_000)

    assert Repo.aggregate(AiProviderAlert, :count) == 1

    events =
      Repo.all(
        from(j in Oban.Job,
          where: j.queue == "ai_monitor",
          select: j.args["event"],
          order_by: j.id
        )
      )

    assert events == ["raised", "escalated"]
  end
end
