defmodule StabileoAi.Limits do
  @moduledoc """
  Changing the real limit of this environment's key at OpenRouter. See
  `specs/services/ai-provider.md`.

  A change is claimed before anything is read, so two people or two servers never overlap; it is
  sent at most once; and it counts as made only when OpenRouter, read again, says so. One whose
  answer was lost is settled by reading, never by sending it again.
  """

  import Ecto.Query, only: [from: 2]

  alias StabileoAi.{Monitor, ProviderKey}
  alias StabileoAi.Limits.{Raise, Target}
  alias StabileoAi.Monitor.{Settings, Situation}
  alias StabileoAi.Workers.LimitNotice
  alias StabileoAuth.{AdminAudit, Sessions}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{Account, AiLimitChange, AiProviderMonitor}

  @recent_s 15 * 60
  @cent 10_000
  @open AiLimitChange.open_statuses()
  # Longer than a change can take with every call timing out.
  @abandoned_s 90
  @not_made_s 180
  @given_up_s 3600
  @shown 10

  def config(name) do
    case :stabileo_ai |> Application.get_env(:limits, []) |> Keyword.get(name) do
      value when is_binary(value) -> StabileoUtils.presence(value)
      _ -> nil
    end
  end

  @doc "The largest limit anybody may set from here, in millionths, or nil when none was authorised."
  def maximum do
    with value when is_binary(value) <- config(:max_usd),
         {dollars, ""} when dollars > 0 and dollars < 1_000_000 <- Float.parse(value) do
      round(dollars * 100) * @cent
    else
      _ -> nil
    end
  end

  @doc "Whether the server lists this person among those who may move money at OpenRouter."
  def allowed?(%Account{email: email}), do: String.downcase(email) in admins()

  defp admins do
    (config(:admins) || "")
    |> String.split([",", " "], trim: true)
    |> Enum.map(&String.downcase/1)
  end

  @doc "Everything it takes to change a limit from here is in place."
  def ready?, do: Target.configured?() and maximum() != nil and admins() != []

  @doc "What this person may do here and now."
  def access(%Account{} = account, session_id, now \\ now()) do
    %{
      via: Target.via(),
      ready: ready?(),
      allowed: allowed?(account),
      recent: Sessions.authenticated_within?(session_id, @recent_s, now),
      recent_minutes: div(@recent_s, 60),
      maximum_micros: maximum()
    }
  end

  @doc "Allowed, signed in a moment ago, and with a server that can do it."
  def authorize(%Account{} = admin, session_id, now) do
    cond do
      not allowed?(admin) -> {:error, :ai_limit_not_allowed}
      not ready?() -> {:error, :ai_limits_not_configured}
      not Sessions.authenticated_within?(session_id, @recent_s, now) -> {:error, :reauthenticate}
      true -> :ok
    end
  end

  @doc """
  Changes the limit to `limit_micros`, provided it still is `expected_limit_micros`, what the
  person was shown. Answers the change, `confirmed` or `uncertain`.
  """
  def change(%Account{} = admin, session_id, attrs, now \\ now()) do
    with :ok <- authorize(admin, session_id, now),
         {:ok, wanted, expected} <- wanted(attrs),
         {:ok, change} <- claim_for(admin, wanted, expected, now) do
      change |> carry_out(now, &check(change, &1, now)) |> outcome(now)
    end
  end

  defp wanted(%{} = attrs) do
    errors =
      for {field, message} <- [
            environment: environment_error(attrs["environment"]),
            currency: if(attrs["currency"] != "usd", do: "must be usd"),
            expected_limit_micros: expected_error(attrs),
            limit_micros: limit_error(attrs["limit_micros"], attrs["expected_limit_micros"])
          ],
          message,
          into: %{},
          do: {field, [message]}

    if errors == %{},
      do: {:ok, attrs["limit_micros"], attrs["expected_limit_micros"]},
      else: {:error, {:validation, errors}}
  end

  defp environment_error(name),
    do: if(name != Monitor.environment(), do: "is not the one this server changes")

  defp expected_error(attrs) do
    case Map.fetch(attrs, "expected_limit_micros") do
      {:ok, nil} -> nil
      {:ok, value} when is_integer(value) and value >= 0 -> nil
      _ -> "must be the limit that was shown"
    end
  end

  defp limit_error(limit, _expected) when not is_integer(limit) or limit <= 0,
    do: "must be more than zero"

  defp limit_error(limit, _expected) when rem(limit, @cent) != 0, do: "must be in whole cents"
  defp limit_error(limit, limit), do: "is the limit already"

  defp limit_error(limit, _expected),
    do: if(limit > maximum(), do: "is over the authorised maximum")

  defp claim_for(admin, wanted, expected, now) do
    details = %{environment: Monitor.environment(), from: expected, to: wanted}

    AdminAudit.run(admin, "ai.limit", fn ->
      with {:ok, change} <- claim("admin", expected, wanted, now, admin.id),
           do: {:ok, change, {"openrouter", change.environment}, details}
    end)
  end

  @doc "Opens a change, or says another one is still open."
  def claim(origin, previous, requested, now, admin_id \\ nil) do
    %AiLimitChange{}
    |> AiLimitChange.changeset(%{
      environment: Monitor.environment(),
      origin: origin,
      admin_id: admin_id,
      previous_micros: previous,
      requested_micros: requested,
      requested_at: now
    })
    |> Repo.insert()
    |> case do
      {:ok, change} -> {:ok, change}
      {:error, %Ecto.Changeset{errors: [environment: _taken]}} -> {:error, :ai_limit_busy}
      {:error, changeset} -> {:error, changeset}
    end
  end

  @doc """
  Reads the key, has `check` agree with what it finds, sends the limit and reads again. `check`
  answers `:ok`, `{:error, reason}`, or `:discard` for a change nobody needs any more.
  """
  def carry_out(%AiLimitChange{} = change, now, check) do
    case read_own() do
      {:ok, key} -> decide(change, key, check.(key), now)
      {:error, reason} -> settle(change, "refused", %{failure: reason}, now)
    end
  end

  defp decide(change, _key, :discard, _now) do
    Repo.delete!(change)
    :discarded
  end

  defp decide(change, key, {:error, reason}, now),
    do: settle(change, "refused", %{failure: to_string(reason), found_micros: key.limit}, now)

  defp decide(change, key, :ok, now) do
    if sending?(change, key, now),
      do: change |> Repo.reload!() |> send_once(now),
      else: Repo.reload!(change)
  end

  # Another server closes a change left unsent for too long, and may have started its own since.
  defp sending?(change, key, now) do
    marks = [sent_at: now, reset: key.reset, period_on: Raise.period_on(key.reset, now)]
    unsent = from(c in AiLimitChange, where: c.status == "pending" and is_nil(c.sent_at))
    {marked, _} = Repo.update_all(from(c in unsent, where: c.id == ^change.id), set: marks)
    marked == 1
  end

  defp send_once(change, now) do
    case Target.set(change.requested_micros) do
      {:refused, reason} -> settle(change, "failed", %{failure: reason}, now)
      _sent_or_unknown -> confirm(change, now)
    end
  end

  # The management credential must be looking at the very key requests run on.
  defp read_own do
    with {:ok, own} <- ProviderKey.fetch(),
         {:ok, key} <- Target.read() do
      if is_binary(own.label) and own.label == key.label,
        do: {:ok, key},
        else: {:error, "wrong_key"}
    else
      _ -> {:error, "unread"}
    end
  end

  defp check(change, key, now) do
    cond do
      key.limit != change.previous_micros -> {:error, :changed}
      too_low?(change.requested_micros, key, now) -> {:error, :too_low}
      true -> :ok
    end
  end

  # Only lowering it can cut a service that is running.
  defp too_low?(wanted, key, now),
    do:
      (is_nil(key.limit) or wanted < key.limit) and wanted - ProviderKey.used(key) < reserve(now)

  @doc "What must stay available, from the readings, or the minimum when there are none."
  def reserve(now) do
    case Repo.get_by(AiProviderMonitor, environment: Monitor.environment()) do
      nil -> Settings.current()["reserve_micros"]
      monitor -> Situation.read(monitor, now).outlook.reserve
    end
  end

  defp confirm(change, now) do
    age = DateTime.diff(now, change.sent_at)
    %{requested_micros: requested, previous_micros: previous} = change

    case Target.read() do
      {:ok, %{limit: ^requested}} ->
        settle(change, "confirmed", %{found_micros: requested}, now)

      {:ok, %{limit: ^previous}} when age < @not_made_s ->
        wait(change)

      {:ok, %{limit: ^previous}} ->
        settle(change, "failed", %{failure: "not_made", found_micros: previous}, now)

      {:ok, %{limit: other}} ->
        settle(change, "superseded", %{failure: "changed", found_micros: other}, now)

      {:error, _reason} when age < @given_up_s ->
        wait(change)

      {:error, _reason} ->
        settle(change, "failed", %{failure: "unconfirmed"}, now)
    end
  end

  defp wait(change), do: update!(change, %{status: "uncertain"})

  defp update!(change, attrs), do: change |> AiLimitChange.changeset(attrs) |> Repo.update!()

  defp settle(change, status, attrs, now) do
    {:ok, settled} =
      Repo.transaction(fn ->
        locked =
          Repo.one!(from(c in AiLimitChange, where: c.id == ^change.id, lock: "FOR UPDATE"))

        if locked.status in @open,
          do: record(locked, Map.merge(attrs, %{status: status, settled_at: now})),
          else: locked
      end)

    settled
  end

  defp record(change, attrs) do
    change = update!(change, attrs)

    if change.status == "confirmed",
      do: Raise.follow(change.previous_micros, change.requested_micros)

    if change.status != "refused", do: {:ok, _job} = Oban.insert(LimitNotice.for(change))
    audit(change)
    change
  end

  defp audit(%AiLimitChange{origin: "admin", admin_id: admin_id} = change)
       when is_binary(admin_id) do
    details = %{
      environment: change.environment,
      from: change.previous_micros,
      to: change.requested_micros,
      status: change.status,
      failure: change.failure
    }

    {:ok, _change} =
      AdminAudit.run(%Account{id: admin_id}, "ai.limit_settled", fn ->
        {:ok, change, {"openrouter", change.environment}, details}
      end)
  end

  defp audit(_change), do: :ok

  defp outcome(%AiLimitChange{status: "confirmed"} = change, now) do
    :ok = Monitor.reread(now)
    {:ok, change}
  end

  defp outcome(%AiLimitChange{status: "uncertain"} = change, _now), do: {:ok, change}
  defp outcome(%AiLimitChange{failure: "changed"}, _now), do: {:error, :ai_limit_changed}
  defp outcome(%AiLimitChange{failure: "too_low"}, _now), do: {:error, :ai_limit_too_low}
  defp outcome(%AiLimitChange{failure: "wrong_key"}, _now), do: {:error, :ai_limit_wrong_key}
  defp outcome(%AiLimitChange{failure: "unread"}, _now), do: {:error, :ai_limit_unread}
  defp outcome(%AiLimitChange{}, _now), do: {:error, :ai_limit_not_made}

  @doc "Reads again for a change whose outcome is unknown, and closes one a stopped server left."
  def settle_open(now \\ now()) do
    case open() do
      %AiLimitChange{sent_at: nil} = change ->
        if DateTime.diff(now, change.requested_at) >= @abandoned_s,
          do: settle(change, "refused", %{failure: "interrupted"}, now)

      %AiLimitChange{} = change ->
        if change.status == "uncertain" or DateTime.diff(now, change.sent_at) >= @abandoned_s,
          do: change |> confirm(now) |> reread(now)

      nil ->
        nil
    end

    :ok
  end

  defp reread(%AiLimitChange{status: "confirmed"}, now), do: Monitor.reread(now)
  defp reread(_change, _now), do: :ok

  def open do
    Repo.one(
      from(c in AiLimitChange,
        where: c.environment == ^Monitor.environment() and c.status in @open
      )
    )
  end

  @doc "What the admin site shows of this environment's changes, newest first."
  def recent do
    Repo.all(
      from(c in AiLimitChange,
        where: c.environment == ^Monitor.environment(),
        order_by: [desc: c.requested_at, desc: c.inserted_at],
        limit: @shown,
        left_join: a in assoc(c, :admin),
        select_merge: %{admin: a}
      )
    )
  end

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)
end
