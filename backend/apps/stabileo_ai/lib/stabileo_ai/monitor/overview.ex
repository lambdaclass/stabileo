defmodule StabileoAi.Monitor.Overview do
  @moduledoc "What the admin site's OpenRouter page shows. Reads only what is already stored."

  alias StabileoAi.{Limits, Monitor}
  alias StabileoAi.Limits.Raise
  alias StabileoAi.Monitor.{Alerts, Card, Channel, Peer, Settings, Situation}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.AiProviderMonitor

  @history 20
  @declared_for_days 7
  @tested_for_days 90

  def read(now) do
    settings = Settings.current()

    monitor =
      if StabileoAi.available?(),
        do: Repo.get_by(AiProviderMonitor, environment: Monitor.environment())

    situation = monitor && Situation.read(monitor, now, peer: Peer.since())

    account = account(situation, settings)

    %{
      environment: Monitor.environment(),
      now: now,
      available: StabileoAi.available?(),
      own: situation && Card.build(situation),
      peer: peer(now),
      account: account,
      first_at_risk: first_at_risk(situation),
      channel: channel(),
      settings: settings,
      limits: %{
        raise: situation && Raise.standing(situation, now),
        changes: Limits.recent()
      },
      alerts: Alerts.open(Monitor.environment()),
      history: Alerts.resolved(Monitor.environment(), @history),
      coverage: coverage(situation, account, settings, now)
    }
  end

  defp peer(now) do
    cond do
      Monitor.environment() != "production" ->
        nil

      not Peer.configured?() ->
        %{environment: Peer.environment(), state: "not_connected", taken_at: nil, card: nil}

      true ->
        monitor = Repo.get_by(AiProviderMonitor, environment: Peer.environment())
        read_at = monitor && monitor.last_ok_at

        %{
          environment: Peer.environment(),
          state: if(Situation.fresh?(read_at, now), do: "ok", else: "stale"),
          taken_at: read_at,
          failure: monitor && monitor.failure,
          card: monitor && monitor.snapshot
        }
    end
  end

  defp account(situation, settings) do
    known? = situation != nil and situation.balance_known?
    outlook = if known?, do: situation.balance_outlook

    %{
      state: account_state(known?, settings["operator"]["balance"]),
      balance_micros: situation && situation.balance,
      taken_at: situation && situation.balance_at,
      failure: situation && situation.monitor.balance_failure,
      reserve_micros: outlook && outlook.reserve,
      hours_left: outlook && outlook.hours_left
    }
  end

  defp account_state(true, _declared), do: "measured"
  defp account_state(false, "unknown"), do: "unavailable"
  defp account_state(false, _declared), do: "declared"

  # Both are drawn down by the same requests, so the one with less time left stops them first.
  defp first_at_risk(nil), do: nil

  defp first_at_risk(situation) do
    limit =
      if situation.cap && situation.key_known?,
        do: {"limit", situation.cap.remaining, situation.outlook.hours_left}

    balance =
      if situation.balance_known?,
        do: {"balance", situation.balance, situation.balance_outlook.hours_left}

    [limit, balance] |> Enum.reject(&is_nil/1) |> sooner()
  end

  defp sooner([]), do: nil

  defp sooner(limits) do
    timed? = Enum.all?(limits, fn {_name, _left, hours} -> is_number(hours) end)
    key = fn {_name, left, hours} -> if timed?, do: {hours, left}, else: left end
    limits |> Enum.min_by(key) |> elem(0)
  end

  # What has to be true for a shortage to be seen and mended in time. Anything not measured or
  # confirmed here counts as missing.
  defp coverage(situation, account, settings, now) do
    operator = settings["operator"]
    confirmed? = recent?(operator["confirmed_at"], now, @declared_for_days)

    [
      item("limit", situation && situation.key_known?),
      item("reserve", situation && situation.key_known? && covered?(situation)),
      item(
        "balance",
        account.state == "measured" or (operator["balance"] == "enough" and confirmed?)
      ),
      item("recharge", operator["recharge"] == "on"),
      item("payment_alerts", operator["payment_alerts"]),
      item("responsible", operator["responsible"] and operator["deputy"]),
      item("channel", Channel.configured?()),
      item("channel_tested", recent?(Channel.last_test()["delivered_at"], now, @tested_for_days)),
      item("escalation", Channel.configured?(:escalation)),
      item("heartbeat", Channel.heartbeat?()),
      item("limits", Limits.ready?())
    ] ++
      if(Monitor.environment() == "production",
        do: [item("staging", Peer.configured?())],
        else: []
      )
  end

  defp item(key, met?), do: %{key: key, met: met? == true}

  defp covered?(%{cap: nil}), do: true
  defp covered?(%{cap: cap, outlook: outlook}), do: cap.remaining >= outlook.reserve

  defp recent?(iso, now, days) when is_binary(iso) do
    case DateTime.from_iso8601(iso) do
      {:ok, at, _offset} -> DateTime.diff(now, at, :day) < days
      _ -> false
    end
  end

  defp recent?(_iso, _now, _days), do: false

  @doc "Where alerts go, and whether they get there."
  def channel do
    %{
      configured: Channel.configured?(),
      escalation: Channel.configured?(:escalation),
      heartbeat: Channel.heartbeat?(),
      undelivered: Alerts.undelivered?(Monitor.environment()),
      tested_at: Channel.last_test()["tested_at"],
      delivered_at: Channel.last_test()["delivered_at"]
    }
  end
end
