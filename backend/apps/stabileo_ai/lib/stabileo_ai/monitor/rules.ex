defmodule StabileoAi.Monitor.Rules do
  @moduledoc """
  Which conditions put the service at risk right now. Pure: `check/1` takes everything known and
  answers the conditions, with the kinds it cannot judge for want of data. Those are neither
  raised nor cleared: an error is never read as zero spending, nor as a recovery.
  """

  @stale_warning_s 15 * 60
  @stale_critical_s 60 * 60
  @peer_s 60 * 60
  # Stripe credits can take up to an hour to be posted.
  @recharge_s 75 * 60
  @expiry_warning_s 14 * 86_400
  @expiry_critical_s 3 * 86_400
  @transient_failures 5

  @from_key ~w(usage reserve projection expiry spike raise)

  @doc """
  `state`: `now`, `settings`, `cap` (`%{limit, remaining}` or nil), `key_known?`, `key_failure`,
  `last_ok_at`, `watched_since`, `outlook`, `expires_at`, `balance` (micros or nil),
  `balance_known?`, `balance_outlook`, `balance_low_since`, `traffic`, `peer`, `raise`.
  """
  def check(state) do
    conditions =
      [
        usage(state),
        reserve(state),
        projection(state),
        balance(state),
        recharge(state),
        refused(state),
        provider(state),
        credential(state),
        stale(state),
        spike(state),
        expiry(state),
        peer(state),
        raise_stopped(state)
      ]
      |> Enum.reject(&is_nil/1)

    %{conditions: conditions, unknown: unknown(state)}
  end

  defp unknown(state) do
    if(state.key_known?, do: [], else: @from_key) ++
      if(state.balance_known? or declared(state) != "unknown", do: [], else: ["balance"]) ++
      if state.balance_known?, do: [], else: ["recharge"]
  end

  @doc "Share of a limit already used, in percent. A limit of zero is used up."
  def used_percent(%{limit: limit}) when limit <= 0, do: 100.0
  def used_percent(%{limit: limit, remaining: left}), do: (limit - left) * 100 / limit

  defp usage(%{key_known?: true, cap: %{} = cap, settings: settings}) do
    used = used_percent(cap)

    level =
      if cap.remaining <= 0,
        do: 100,
        else: settings["levels"] |> Enum.filter(&(used >= &1)) |> List.last()

    if level do
      severity = if level >= List.last(settings["levels"]), do: "critical", else: "warning"

      condition("usage", severity, level, %{
        "used_percent" => Float.floor(used, 1),
        "limit_micros" => cap.limit,
        "remaining_micros" => cap.remaining
      })
    end
  end

  defp usage(_state), do: nil

  defp reserve(%{key_known?: true, cap: %{remaining: left} = cap, outlook: outlook})
       when left > 0 do
    if left < outlook.reserve do
      condition("reserve", "critical", 0, %{
        "remaining_micros" => left,
        "reserve_micros" => outlook.reserve,
        "limit_micros" => cap.limit
      })
    end
  end

  defp reserve(_state), do: nil

  defp projection(
         %{key_known?: true, cap: %{remaining: left}, outlook: %{hours_left: hours}} = state
       )
       when left > 0 and is_number(hours) do
    soon = hours <= state.settings["intervention_hours"]

    if state.outlook.before_reset == true or (state.outlook.before_reset == nil and soon) do
      condition(
        "projection",
        if(soon, do: "critical", else: "warning"),
        if(soon, do: 1, else: 0),
        %{
          "hours_left" => Float.round(hours * 1.0, 1),
          "runs_out_at" => iso(state.outlook.runs_out_at),
          "resets_at" => iso(state.outlook.resets_at)
        }
      )
    end
  end

  defp projection(_state), do: nil

  defp balance(%{balance_known?: true, balance: balance}) when balance <= 0,
    do: condition("balance", "critical", 2, %{"balance_micros" => balance})

  defp balance(%{balance_known?: true, balance: balance, balance_outlook: outlook} = state) do
    if balance < outlook.reserve do
      severity =
        if state.settings["operator"]["recharge"] == "on", do: "warning", else: "critical"

      condition("balance", severity, 1, %{
        "balance_micros" => balance,
        "reserve_micros" => outlook.reserve
      })
    end
  end

  defp balance(state) do
    case declared(state) do
      "empty" -> condition("balance", "critical", 2, %{"declared" => true})
      "low" -> condition("balance", "warning", 1, %{"declared" => true})
      _ -> nil
    end
  end

  defp declared(state), do: state.settings["operator"]["balance"]

  defp recharge(%{balance_known?: true, balance_low_since: %DateTime{} = since} = state) do
    operator = state.settings["operator"]

    if operator["recharge"] == "on" and DateTime.diff(state.now, since) >= @recharge_s do
      condition("recharge", "critical", 0, %{
        "balance_micros" => state.balance,
        "threshold_micros" => operator["recharge_threshold_micros"],
        "since" => iso(since)
      })
    end
  end

  defp recharge(_state), do: nil

  defp refused(%{traffic: %{refused: refused, refusal: category}}) when refused > 0,
    do: condition("refused", "critical", 0, %{"requests" => refused, "category" => category})

  defp refused(_state), do: nil

  defp provider(%{traffic: %{troubled: troubled, finished: finished, trouble: category}})
       when troubled >= @transient_failures and troubled * 2 >= finished,
       do: condition("provider", "warning", 0, %{"requests" => troubled, "category" => category})

  defp provider(_state), do: nil

  defp credential(%{key_failure: "credential"}), do: condition("credential", "critical", 0, %{})
  defp credential(_state), do: nil

  defp stale(%{key_failure: "credential"}), do: nil

  defp stale(state) do
    since = state.last_ok_at || state.watched_since
    age = DateTime.diff(state.now, since)

    if age > @stale_warning_s do
      critical? = age > @stale_critical_s

      condition(
        "stale",
        if(critical?, do: "critical", else: "warning"),
        if(critical?, do: 1, else: 0),
        %{"since" => iso(since), "failure" => state.key_failure}
      )
    end
  end

  defp spike(%{key_known?: true, outlook: outlook, settings: settings}) do
    if spiking?(outlook, settings) do
      condition("spike", "warning", 0, %{
        "last_hour_micros" => outlook.last_hour,
        "usual_hour_micros" => outlook.usual_hour
      })
    end
  end

  defp spike(_state), do: nil

  defp expiry(%{key_known?: true, expires_at: %DateTime{} = at, now: now}) do
    case DateTime.diff(at, now) do
      left when left <= @expiry_critical_s ->
        condition("expiry", "critical", 1, %{"expires_at" => iso(at)})

      left when left <= @expiry_warning_s ->
        condition("expiry", "warning", 0, %{"expires_at" => iso(at)})

      _ ->
        nil
    end
  end

  defp expiry(_state), do: nil

  defp peer(%{peer: %{environment: name, since: since}, now: now}) do
    if DateTime.diff(now, since) > @peer_s,
      do: condition("peer", "warning", 0, %{"environment" => name, "since" => iso(since)})
  end

  defp peer(_state), do: nil

  # An authorised raise that would not act is worth knowing before it is needed, except for what
  # passes on its own.
  defp raise_stopped(%{key_known?: true, raise: %{"state" => "stopped"} = raise}) do
    details = %{"reason" => raise["reason"]}

    cond do
      raise["needed"] -> condition("raise", "critical", 1, details)
      raise["reason"] in ["spike", "no_history"] -> nil
      true -> condition("raise", "warning", 0, details)
    end
  end

  defp raise_stopped(_state), do: nil

  @doc "Whether the last hour's spending is out of the ordinary."
  def spiking?(%{last_hour: last, usual_hour: usual}, settings)
      when is_integer(last) and is_integer(usual),
      do: last >= settings["spike_micros"] and last >= usual * settings["spike_factor"]

  def spiking?(_outlook, _settings), do: false

  defp condition(kind, severity, level, details),
    do: %{kind: kind, severity: severity, level: level, details: details}

  defp iso(nil), do: nil
  defp iso(at), do: DateTime.to_iso8601(at)
end
