defmodule StabileoAi.Limits.Raise do
  @moduledoc """
  Raising production's limit before it runs out, by an amount and up to a total a person
  authorised for a while. Off until somebody does, and it stops at the first thing that is not as
  it was then: another key, a limit somebody changed by hand, a period it cannot tell, too little
  balance behind it, spending out of the ordinary, or readings it does not have.

  It never lowers a limit, touches another budget or pays for anything: a raised limit is worth
  what the account can cover. What it raised stays raised when the period starts again.
  """

  import Ecto.Query, only: [from: 2]

  alias StabileoAi.{Limits, Monitor, ProviderKey}
  alias StabileoAi.Monitor.{Rules, Situation}
  alias StabileoAuth.AdminAudit
  alias StabileoRepo.{Repo, SystemSettings}
  alias StabileoRepo.Schemas.{Account, AiLimitChange, AiProviderMonitor}

  @key "ai_limit_raise"
  @description "The authorised automatic raise of OpenRouter's limit"
  @cent 10_000
  @usd 1_000_000
  @longest_days 90
  @cooling_s 3600
  @amounts ~w(trigger_micros step_micros period_cap_micros)
  @off %{
    "enabled" => false,
    "trigger_micros" => nil,
    "step_micros" => nil,
    "period_cap_micros" => nil,
    "expires_at" => nil,
    "authorized_at" => nil,
    "baseline_micros" => nil,
    "fingerprint" => nil
  }
  @wait_ms 250
  @waits 32

  def policy, do: Map.merge(@off, Map.take(SystemSettings.get(@key) || %{}, Map.keys(@off)))

  @doc "Authorises it from here on, with the limit and the key as they are now."
  def authorize(%Account{} = admin, session_id, attrs, now \\ now()) do
    with :ok <- Limits.authorize(admin, session_id, now),
         {:ok, terms} <- terms(attrs, now),
         {:ok, key} <- live_key(),
         policy =
           Map.merge(terms, %{
             "enabled" => true,
             "authorized_at" => DateTime.to_iso8601(now),
             "baseline_micros" => key.limit,
             "fingerprint" => Monitor.fingerprint()
           }),
         :ok <- free(judge(policy, facts(situation(now), now, key))) do
      AdminAudit.run(admin, "ai.limit_raise", fn -> save(policy, details(policy)) end)
    end
  end

  defp free({:stopped, reason}), do: {:error, {:ai_raise_blocked, reason}}
  defp free(_ready_or_due), do: :ok

  defp live_key do
    case ProviderKey.fetch() do
      {:ok, key} -> {:ok, key}
      _ -> {:error, :ai_limit_unread}
    end
  end

  @doc "Turning it off takes the permission and not a fresh sign-in: it is the brake."
  def stop(%Account{} = admin) do
    if Limits.allowed?(admin),
      do:
        AdminAudit.run(admin, "ai.limit_raise", fn ->
          save(Map.put(policy(), "enabled", false), %{enabled: false})
        end),
      else: {:error, :ai_limit_not_allowed}
  end

  defp save(policy, details) do
    with {:ok, _setting} <-
           SystemSettings.set(@key, policy, @description),
         do: {:ok, policy, {"openrouter", Monitor.environment()}, details}
  end

  defp details(policy),
    do: Map.take(policy, ["enabled", "expires_at" | @amounts])

  defp terms(attrs, now) do
    errors =
      for field <- @amounts, message = amount_error(attrs[field]), into: %{} do
        {field, [message]}
      end

    errors =
      errors
      |> add("period_cap_micros", cap_error(attrs, errors))
      |> add("expires_at", expiry_error(attrs["expires_at"], now))
      |> add("environment", environment_error(attrs["environment"]))

    if errors == %{},
      do: {:ok, Map.take(attrs, ["expires_at" | @amounts])},
      else: {:error, {:validation, errors}}
  end

  defp add(errors, _field, nil), do: errors
  defp add(errors, field, message), do: Map.put_new(errors, field, [message])

  defp amount_error(value)
       when is_integer(value) and value >= @usd and rem(value, @cent) == 0 and
              value < 1_000_000 * @usd,
       do: nil

  defp amount_error(_value), do: "must be at least one dollar, in whole cents"

  defp cap_error(attrs, errors) when errors == %{},
    do: if(attrs["period_cap_micros"] < attrs["step_micros"], do: "must cover one raise")

  defp cap_error(_attrs, _errors), do: nil

  defp expiry_error(value, now) do
    with true <- is_binary(value),
         {:ok, at, _offset} <- DateTime.from_iso8601(value),
         true <- DateTime.after?(at, now) and DateTime.diff(at, now, :day) <= @longest_days do
      nil
    else
      _ -> "must be a time within #{@longest_days} days"
    end
  end

  defp environment_error(name),
    do: if(name != Monitor.environment(), do: "is not the one this server changes")

  @doc "Follows a change made from here, so only one made elsewhere counts as made by hand."
  def follow(previous, requested) do
    policy = policy()

    if policy["baseline_micros"] == previous and previous != nil,
      do:
        {:ok, _setting} =
          SystemSettings.set(@key, Map.put(policy, "baseline_micros", requested), @description)

    :ok
  end

  @doc "How it stands, for the admin site and the alerts: `off`, `ready`, `due` or `stopped`."
  def standing(%Situation{} = situation, now) do
    policy = policy()
    facts = if policy["enabled"], do: facts(situation, now)

    {state, reason} =
      case facts && judge(policy, facts) do
        nil -> {"off", nil}
        {:stopped, reason} -> {"stopped", to_string(reason)}
        {:due, _target} -> {"due", nil}
        :ready -> {"ready", nil}
      end

    policy
    |> Map.take(["enabled", "expires_at", "authorized_at" | @amounts])
    |> Map.merge(%{
      "possible" => possible?(),
      "state" => state,
      "reason" => reason,
      "raised_micros" => raised(period_on(situation.cap && situation.cap.reset, now)),
      "needed" => state == "stopped" and short?(policy, facts)
    })
  end

  @doc "Whether this server would let anybody authorise it."
  def possible?,
    do:
      Monitor.environment() == "production" and Limits.config(:auto_raise) == "on" and
        Limits.ready?()

  defp short?(policy, %{remaining: remaining}) when is_integer(remaining),
    do: remaining < policy["trigger_micros"]

  defp short?(_policy, _facts), do: false

  @doc """
  Raises the limit when it is due. `key` is one just read, for a request that was refused; without
  it the last reading is looked at. Either way the key is read again before anything is sent.
  """
  def consider(now \\ now(), key \\ nil) do
    policy = policy()

    with true <- policy["enabled"],
         %Situation{} = situation <- situation(now),
         facts = facts(situation, now, key),
         {:due, target} <- judge(policy, facts),
         {:ok, change} <- Limits.claim("automatic", facts.limit, target, now) do
      Limits.carry_out(change, now, &still_due(change, situation, &1, now))
    else
      {:error, reason} -> {:error, reason}
      _ -> :rest
    end
  end

  # Another server may have raised it between the reading and the claim.
  defp still_due(%{requested_micros: target}, situation, key, now) do
    case judge(policy(), facts(situation, now, key)) do
      {:due, ^target} -> :ok
      {:stopped, reason} -> {:error, reason}
      _ -> :discard
    end
  end

  @doc """
  For a request OpenRouter refused over the key's own limit: whether the authorised raise made
  room. Of several refused together one raises it and the rest wait for that one.
  """
  def rescue_request(%ProviderKey{} = key, now \\ now()) do
    case consider(now, key) do
      %AiLimitChange{status: "confirmed"} ->
        Monitor.raised()
        true

      {:error, :ai_limit_busy} ->
        settled?(@waits)

      # `key` was read before another request raised it, so it no longer looks as authorised.
      _ ->
        policy()["enabled"] and room?()
    end
  end

  defp settled?(0), do: false

  defp settled?(left) do
    case Limits.open() do
      nil ->
        room?()

      _change ->
        receive do
        after
          @wait_ms -> settled?(left - 1)
        end
    end
  end

  defp room? do
    case ProviderKey.fetch() do
      {:ok, key} -> ProviderKey.room?(key)
      _ -> false
    end
  end

  defp situation(now) do
    case Repo.get_by(AiProviderMonitor, environment: Monitor.environment()) do
      nil -> nil
      monitor -> Situation.read(monitor, now)
    end
  end

  defp facts(situation, now, key \\ nil)
  defp facts(nil, now, _key), do: facts_of(%{now: now, known?: false})

  defp facts(%Situation{} = situation, now, key) do
    situation
    |> limit_facts(key)
    |> Map.merge(%{
      now: now,
      balance: if(situation.balance_known?, do: situation.balance),
      usual_hour: situation.outlook.usual_hour,
      spiking?: Rules.spiking?(situation.outlook, situation.settings)
    })
    |> facts_of()
  end

  defp limit_facts(_situation, %ProviderKey{} = key),
    do: limit_facts(true, key.limit, key.reset, key.effective)

  defp limit_facts(%{reading: nil}, nil), do: %{known?: false}

  defp limit_facts(%{reading: reading} = situation, nil) do
    limit = changed_since(reading) || reading.limit_micros
    cap = moved(situation.cap, reading.limit_micros, limit)
    limit_facts(situation.key_known?, limit, reading.reset, cap)
  end

  # A reading older than the last change made from here would look like a change made by hand.
  defp changed_since(reading) do
    Repo.one(
      from(c in AiLimitChange,
        where: c.environment == ^reading.environment and c.status == "confirmed",
        where: c.settled_at > ^reading.taken_at,
        order_by: [desc: c.settled_at],
        limit: 1,
        select: c.requested_micros
      )
    )
  end

  defp moved(%{scope: "key_limit"} = cap, from, to) when is_integer(from),
    do: %{cap | remaining: cap.remaining + to - from}

  defp moved(cap, _from, _to), do: cap

  defp limit_facts(known?, limit, reset, cap) do
    %{
      known?: known?,
      limit: limit,
      reset: reset,
      remaining: cap && cap.remaining,
      scope: cap && cap.scope
    }
  end

  defp facts_of(facts) do
    policy = policy()

    Map.merge(
      %{limit: nil, remaining: nil, reset: nil, scope: nil, balance: nil, usual_hour: nil},
      Map.merge(facts, %{
        possible?: possible?(),
        fingerprint: Monitor.fingerprint(),
        maximum: Limits.maximum(),
        raised: raised(period_on(facts[:reset], facts.now)),
        failed?: failed_lately?(policy["authorized_at"], facts.now)
      })
    )
  end

  @doc """
  What the terms say of the facts: `{:due, limit}`, `:ready` while there is enough left, or
  `{:stopped, reason}` with the first thing in the way. Pure.
  """
  def judge(policy, facts) do
    case Enum.find(stops(), fn {_reason, stops?} -> stops?.(policy, facts) end) do
      {reason, _stops?} -> {:stopped, reason}
      nil -> due(policy, facts)
    end
  end

  defp due(policy, facts) do
    if facts.remaining < policy["trigger_micros"],
      do: {:due, facts.limit + policy["step_micros"]},
      else: :ready
  end

  defp stops do
    [
      not_allowed: fn _p, f -> not f.possible? end,
      expired: fn p, f -> expired?(p["expires_at"], f.now) end,
      unread: fn _p, f -> not f.known? or is_nil(f.limit) or is_nil(f.remaining) end,
      key_changed: fn p, f -> p["fingerprint"] != f.fingerprint end,
      changed_by_hand: fn p, f -> p["baseline_micros"] != f.limit end,
      no_period: fn _p, f -> is_nil(f.reset) end,
      other_budget: fn _p, f -> f.scope != "key_limit" end,
      last_failed: fn _p, f -> f.failed? end,
      balance_unknown: fn _p, f -> is_nil(f.balance) end,
      balance_short: fn p, f -> f.balance < max(f.remaining, 0) + p["step_micros"] end,
      no_history: fn _p, f -> is_nil(f.usual_hour) end,
      spike: fn _p, f -> f.spiking? end,
      period_cap: fn p, f -> f.raised + p["step_micros"] > p["period_cap_micros"] end,
      authorised_maximum: fn p, f -> f.limit + p["step_micros"] > f.maximum end
    ]
  end

  def reasons, do: Enum.map(stops(), fn {reason, _stops?} -> to_string(reason) end)

  defp expired?(iso, now) do
    case is_binary(iso) and DateTime.from_iso8601(iso) do
      {:ok, at, _offset} -> not DateTime.after?(at, now)
      _ -> true
    end
  end

  @doc "The first day of the period `now` is in, in UTC as OpenRouter counts them."
  def period_on("daily", now), do: DateTime.to_date(now)
  def period_on("weekly", now), do: now |> DateTime.to_date() |> Date.beginning_of_week()
  def period_on("monthly", now), do: now |> DateTime.to_date() |> Date.beginning_of_month()
  def period_on(_unknown, _now), do: nil

  @doc "What was raised in a period. One whose outcome is not known counts as made."
  def raised(nil), do: 0

  def raised(period_on) do
    Repo.one(
      from(c in AiLimitChange,
        where:
          c.environment == ^Monitor.environment() and c.origin == "automatic" and
            c.period_on == ^period_on,
        where:
          c.status in ["confirmed", "uncertain"] or
            (c.status == "pending" and not is_nil(c.sent_at)) or c.failure == "unconfirmed",
        select: coalesce(sum(c.requested_micros - c.previous_micros), 0)
      )
    )
    |> to_integer()
  end

  defp to_integer(%Decimal{} = sum), do: Decimal.to_integer(sum)
  defp to_integer(sum), do: sum

  defp failed_lately?(authorized_at, now) do
    since = DateTime.add(now, -@cooling_s, :second)

    since =
      case is_binary(authorized_at) and DateTime.from_iso8601(authorized_at) do
        {:ok, at, _offset} -> Enum.max([since, at], DateTime)
        _ -> since
      end

    Repo.exists?(
      from(c in AiLimitChange,
        where:
          c.environment == ^Monitor.environment() and c.origin == "automatic" and
            c.status in ["failed", "refused", "superseded"] and c.settled_at > ^since
      )
    )
  end

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)
end
