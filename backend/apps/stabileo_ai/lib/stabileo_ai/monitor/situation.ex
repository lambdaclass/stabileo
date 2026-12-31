defmodule StabileoAi.Monitor.Situation do
  @moduledoc "Everything known about an environment's account at a moment, for the alerts and for the admin site."

  alias StabileoAi.Monitor.{Outlook, Readings, Settings, Traffic}
  alias StabileoRepo.Schemas.AiProviderMonitor

  @fresh_s 15 * 60

  defstruct [
    :environment,
    :now,
    :settings,
    :monitor,
    :reading,
    :cap,
    :key_known?,
    :key_failure,
    :last_ok_at,
    :watched_since,
    :outlook,
    :expires_at,
    :balance,
    :balance_at,
    :balance_known?,
    :balance_outlook,
    :balance_low_since,
    :traffic,
    :peer,
    :raise,
    recent: []
  ]

  def read(%AiProviderMonitor{} = monitor, now, opts \\ []) do
    settings = Settings.current()
    recent = Readings.recent(monitor.environment, now)
    reading = Readings.last(monitor.environment)
    cap = Readings.cap(reading)
    traffic = Traffic.read(now)
    demand = [active: traffic.active, costliest: traffic.costliest]
    balance = recent |> Enum.filter(&is_integer(&1.balance_micros)) |> List.last()
    balance_micros = balance && balance.balance_micros

    %__MODULE__{
      environment: monitor.environment,
      now: now,
      settings: settings,
      monitor: monitor,
      reading: reading,
      recent: recent,
      cap: cap,
      key_known?: fresh?(monitor.last_ok_at, now) and reading != nil,
      key_failure: monitor.failure,
      last_ok_at: monitor.last_ok_at,
      watched_since: monitor.inserted_at,
      outlook:
        recent
        |> Readings.key_series()
        |> Outlook.read(
          settings,
          now,
          [remaining: cap && cap.remaining, resets_at: cap && cap.resets_at] ++ demand
        ),
      expires_at: reading && reading.expires_at,
      balance: balance_micros,
      balance_at: balance && balance.taken_at,
      balance_known?: balance != nil and fresh?(balance.taken_at, now),
      balance_outlook:
        recent
        |> Readings.account_series()
        |> Outlook.read(settings, now, [remaining: balance_micros] ++ demand),
      balance_low_since:
        Readings.low_since(recent, settings["operator"]["recharge_threshold_micros"]),
      traffic: traffic,
      peer: opts[:peer]
    }
  end

  def fresh?(nil, _now), do: false
  def fresh?(at, now), do: DateTime.diff(now, at) <= @fresh_s
end
