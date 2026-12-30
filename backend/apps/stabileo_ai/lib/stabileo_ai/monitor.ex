defmodule StabileoAi.Monitor do
  @moduledoc """
  Watches what Stabileo AI may still spend at OpenRouter, so it does not stop for want of money
  nobody knew was short. Each environment reads its own key; production also shows staging's
  figures. See `specs/services/ai-provider.md`.

  Nothing here is in the path of a request: a monitor that fails, or knows nothing, blocks no one.
  """

  import Ecto.Query, only: [from: 2]

  require Logger

  alias StabileoAi.{Limits, ProviderBalance, ProviderFailure, ProviderKey}
  alias StabileoAi.Limits.Raise

  alias StabileoAi.Monitor.{
    Alerts,
    Card,
    Channel,
    Messages,
    Overview,
    Peer,
    Readings,
    Rules,
    Settings,
    Situation
  }

  alias StabileoAi.Workers.{AlertDelivery, ProviderMonitor}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{Account, AiProviderMonitor}
  alias StabileoUtils.BuildInfo

  @environments %{
    "prod" => "production",
    "production" => "production",
    "staging" => "staging",
    "test" => "test"
  }
  @refresh_gap_s 20
  @longest_backoff_min 15
  @longest_wait_s 3600

  def environment, do: Map.get(@environments, BuildInfo.environment(), "development")

  def config(name) do
    case :stabileo_ai |> Application.get_env(:monitor, []) |> Keyword.get(name) do
      value when is_binary(value) -> StabileoUtils.presence(value)
      _ -> nil
    end
  end

  @doc "`url` when it is one a credential may be sent to."
  def https("https://" <> _rest = url), do: url
  def https(_url), do: nil

  @doc """
  Settles a change of limit whose outcome is unknown, reads OpenRouter when the interval has
  passed, and escalates what nobody has answered.
  """
  def tick(now \\ now()) do
    if StabileoAi.available?() do
      ensure(environment(), now)
      aside("A change of limit could not be settled", fn -> Limits.settle_open(now) end)
      if claim_due(now), do: sample(now)
      escalate(now)
    end

    :ok
  end

  @doc """
  Reads now, for a request OpenRouter just refused or a person who asked. Within `#{@refresh_gap_s}`
  seconds of the last reading, or while OpenRouter asks to wait, only the alerts are reviewed.
  """
  def refresh(now \\ now()) do
    if StabileoAi.available?() do
      ensure(environment(), now)
      if claim_early(now), do: sample(now), else: evaluate(now)
    end

    :ok
  end

  @doc "Reads again at once, after the limit was changed. Still not while OpenRouter asks to wait."
  def reread(now \\ now()) do
    aside("The limit could not be read again after a change", fn ->
      ensure(environment(), now)

      if claim(from(m in own(), where: is_nil(m.failure) or m.failure != "rate_limited"), now),
        do: read_in(now)

      evaluate(now)
    end)

    :ok
  end

  # What goes wrong here must not keep the alerts from going out.
  defp aside(message, fun) do
    fun.()
  rescue
    error ->
      Logger.error("#{message}: #{inspect(error.__struct__)}")
      nil
  end

  @doc "Has a refusal over Stabileo's own account looked at right away. Never fails its caller."
  def refused, do: look(%{"now" => true}, unique: [period: 60])

  @doc "Has a limit raised for a waiting request read again right away. Never fails its caller."
  def raised, do: look(%{"raised" => true}, [])

  defp look(args, options) do
    args |> ProviderMonitor.new(options) |> Oban.insert()
    :ok
  rescue
    error ->
      Logger.error("The monitor could not be asked to look: #{inspect(error.__struct__)}")
      :ok
  end

  defp ensure(environment, now) do
    %AiProviderMonitor{}
    |> AiProviderMonitor.changeset(%{environment: environment, next_sample_at: now})
    |> Repo.insert(on_conflict: :nothing, conflict_target: :environment)

    :ok
  end

  defp claim_due(now), do: claim(from(m in own(), where: m.next_sample_at <= ^now), now)

  defp claim_early(now) do
    gap = DateTime.add(now, -@refresh_gap_s, :second)

    claim(
      from(m in own(),
        where: is_nil(m.last_attempt_at) or m.last_attempt_at <= ^gap,
        where: is_nil(m.failure) or m.failure != "rate_limited" or m.next_sample_at <= ^now
      ),
      now
    )
  end

  defp claim(query, now) do
    next = DateTime.add(now, Settings.current()["sample_minutes"], :minute)
    {count, _} = Repo.update_all(query, set: [next_sample_at: next, last_attempt_at: now])
    count == 1
  end

  defp own, do: from(m in AiProviderMonitor, where: m.environment == ^environment())

  defp sample(now) do
    read_in(now)

    raised = aside("The limit could not be raised", fn -> Raise.consider(now) end)
    if match?(%{status: "confirmed"}, raised), do: read_in(now)

    if Peer.configured?(), do: keep_peer(Peer.fetch(), now)
    evaluate(now)
    beat(now)
  end

  defp read_in(now) do
    key = ProviderKey.fetch()
    keep(environment(), key, ProviderBalance.fetch(), now)
  end

  defp keep(environment, {:ok, key}, account, now) do
    fingerprint = fingerprint()
    monitor = Repo.get_by!(AiProviderMonitor, environment: environment)
    {:ok, _reading} = Readings.store(environment, key, found(account), fingerprint, now)
    Readings.prune(environment, now)

    change(monitor, %{
      last_ok_at: now,
      failures: 0,
      failure: nil,
      fingerprint: fingerprint,
      rotated_at:
        if(monitor.fingerprint in [nil, fingerprint], do: monitor.rotated_at, else: now),
      balance_failure: failure(account)
    })
  end

  defp keep(environment, {:error, reason} = answer, account, now) do
    monitor = Repo.get_by!(AiProviderMonitor, environment: environment)
    failures = monitor.failures + 1
    Logger.warning("OpenRouter's key could not be read: #{failure(answer)}")

    change(monitor, %{
      failures: failures,
      failure: failure(answer),
      balance_failure: failure(account),
      next_sample_at: DateTime.add(now, backoff_s(failures, reason), :second)
    })
  end

  defp keep_peer(answer, now) do
    ensure(Peer.environment(), now)
    monitor = Repo.get_by!(AiProviderMonitor, environment: Peer.environment())

    case answer do
      {:ok, card} ->
        change(monitor, %{
          last_attempt_at: now,
          last_ok_at: now,
          failures: 0,
          failure: nil,
          snapshot: card
        })

      {:error, failure} ->
        change(monitor, %{last_attempt_at: now, failures: monitor.failures + 1, failure: failure})
    end
  end

  defp change(monitor, attrs), do: monitor |> AiProviderMonitor.changeset(attrs) |> Repo.update!()

  defp backoff_s(failures, reason) do
    minutes = min(Integer.pow(2, min(failures, 10) - 1), @longest_backoff_min)
    max(minutes * 60, asked_wait(reason))
  end

  defp asked_wait(%ProviderFailure{asked_wait: s}) when is_integer(s), do: min(s, @longest_wait_s)
  defp asked_wait(_reason), do: 0

  defp found({:ok, account}), do: account
  defp found(_answer), do: nil

  defp failure({:ok, _answer}), do: nil
  defp failure({:error, %ProviderFailure{category: category}}), do: category
  defp failure({:error, reason}), do: to_string(reason)

  @doc "Tells the key in use from another. One way and of a random key, so it says nothing of either."
  def fingerprint,
    do: :sha256 |> :crypto.hash(StabileoAi.api_key()) |> Base.encode16() |> binary_part(0, 16)

  defp evaluate(now) do
    {:ok, :ok} =
      Repo.transaction(fn ->
        monitor = Repo.one!(from(m in own(), lock: "FOR UPDATE"))
        situation = Situation.read(monitor, now, peer: Peer.since())
        checked = Rules.check(%{situation | raise: Raise.standing(situation, now)})
        told = Alerts.reconcile(environment(), checked, now)
        waiting = if Channel.configured?(), do: Alerts.never_sent(environment()), else: []
        deliver("raised", Enum.uniq(told.raised ++ waiting))
        deliver("cleared", told.cleared)
      end)

    :ok
  end

  defp escalate(now) do
    minutes = Settings.current()["escalate_minutes"]

    {:ok, :ok} =
      Repo.transaction(fn ->
        deliver("escalated", Alerts.escalate(environment(), minutes, now))
      end)

    :ok
  end

  defp deliver(_event, []), do: :ok

  defp deliver(event, ids) do
    {:ok, _job} =
      %{"event" => event, "environment" => environment(), "alerts" => ids}
      |> AlertDelivery.new()
      |> Oban.insert()

    :ok
  end

  # Withheld when the figures are old or a critical alert could not be sent: then the outside
  # service is the one left to call someone.
  defp beat(now) do
    monitor = Repo.one!(own())

    if Channel.heartbeat?() and Situation.fresh?(monitor.last_ok_at, now) and
         not Alerts.undelivered?(environment()),
       do: Channel.heartbeat()

    :ok
  end

  @doc "This environment's figures for another one to show, or that there are none."
  def metrics(now \\ now()) do
    case Repo.one(own()) do
      nil -> {:error, :not_found}
      monitor -> {:ok, monitor |> Situation.read(now) |> Card.build()}
    end
  end

  @doc "All the admin site shows."
  defdelegate status(now \\ now()), to: Overview, as: :read

  @doc "Sends a message that says it is a test, on both topics, and remembers whether it went out."
  def test_channel(now \\ now()) do
    message = Messages.test(environment(), Settings.current()["language"])
    targets = Enum.filter([:main, :escalation], &Channel.configured?/1)
    results = Enum.map(targets, &Channel.send(&1, message))

    cond do
      results == [] ->
        {:error, :ai_channel_not_configured}

      Enum.all?(results, &(&1 == :ok)) ->
        Channel.tested(now, delivered?: true)
        {:ok, Overview.channel()}

      true ->
        Channel.tested(now, delivered?: false)
        {:error, :ai_channel_failed}
    end
  end

  def acknowledge(id, %Account{} = admin, now \\ now()),
    do: Alerts.acknowledge(environment(), id, admin, now)

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)
end
