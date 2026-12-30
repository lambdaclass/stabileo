defmodule StabileoAi.Monitor.Alerts do
  @moduledoc """
  Opens, raises and clears the alerts of an environment from what `Rules` finds, and says which
  ones someone must hear about. Runs inside the transaction that holds the environment's row, so
  two servers never open the same alert or send it twice.

  A condition must be gone for `@clear_s` before its alert clears, and one that comes back soon
  after is recorded without another message unless it is critical.
  """

  import Ecto.Query

  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{Account, AiProviderAlert}

  @clear_s 9 * 60
  @quiet_s 6 * 3600
  @reminder_s 6 * 3600

  @doc "Answers `%{raised: ids, cleared: ids}`, the alerts to be told about."
  def reconcile(environment, %{conditions: conditions, unknown: unknown}, now) do
    open = Map.new(open(environment), &{&1.kind, &1})
    found = MapSet.new(conditions, & &1.kind)

    raised =
      for condition <- conditions,
          alert = raise_or_keep(open[condition.kind], environment, condition, now),
          do: alert.id

    cleared =
      for {kind, alert} <- open,
          kind not in found and kind not in unknown,
          DateTime.diff(now, alert.seen_at) >= @clear_s,
          cleared = clear(alert, now),
          cleared.notified_at,
          do: cleared.id

    %{raised: raised, cleared: cleared}
  end

  defp raise_or_keep(nil, environment, condition, now) do
    quiet? = condition.severity == "warning" and recent?(environment, condition.kind, now)

    alert =
      %AiProviderAlert{}
      |> AiProviderAlert.changeset(
        Map.merge(condition, %{
          environment: environment,
          opened_at: now,
          seen_at: now,
          delivery: if(quiet?, do: "quiet", else: "pending")
        })
      )
      |> Repo.insert!()

    unless quiet?, do: alert
  end

  defp raise_or_keep(%AiProviderAlert{} = alert, _environment, condition, now) do
    worse? = worse?(condition, alert)
    seen = Map.put(condition, :seen_at, now)

    changes =
      if worse?,
        do:
          Map.merge(seen, %{
            delivery: "pending",
            acknowledged_at: nil,
            acknowledged_by_id: nil,
            escalated_at: nil
          }),
        else: seen

    alert = alert |> AiProviderAlert.changeset(changes) |> Repo.update!()
    if worse?, do: alert
  end

  defp worse?(condition, alert) do
    condition.level > alert.level or
      (condition.severity == "critical" and alert.severity == "warning")
  end

  defp clear(alert, now) do
    alert
    |> AiProviderAlert.changeset(%{status: "resolved", resolved_at: now})
    |> Repo.update!()
  end

  defp recent?(environment, kind, now) do
    since = DateTime.add(now, -@quiet_s, :second)

    Repo.exists?(
      from(a in AiProviderAlert,
        where:
          a.environment == ^environment and a.kind == ^kind and a.resolved_at >= ^since and
            not is_nil(a.notified_at)
      )
    )
  end

  @doc """
  Critical alerts nobody has acknowledged after `minutes`, or that could not be delivered. Marks
  them as escalated, so each is answered once and again only after a few hours.
  """
  def escalate(environment, minutes, now) do
    waited = DateTime.add(now, -minutes * 60, :second)
    reminded = DateTime.add(now, -@reminder_s, :second)

    {_count, ids} =
      Repo.update_all(
        from(a in AiProviderAlert,
          where:
            a.environment == ^environment and a.status == "open" and a.severity == "critical" and
              is_nil(a.acknowledged_at) and a.delivery != "off",
          where: a.delivery == "failed" or (a.delivery == "sent" and a.notified_at <= ^waited),
          where: is_nil(a.escalated_at) or a.escalated_at <= ^reminded,
          select: a.id
        ),
        set: [escalated_at: now]
      )

    ids
  end

  @doc "Open alerts that rose while there was no channel to send them on."
  def never_sent(environment) do
    Repo.all(
      from(a in AiProviderAlert,
        where: a.environment == ^environment and a.status == "open" and a.delivery == "off",
        select: a.id
      )
    )
  end

  def open(environment) do
    Repo.all(
      from(a in AiProviderAlert,
        where: a.environment == ^environment and a.status == "open",
        order_by: [asc: a.severity, desc: a.opened_at]
      )
    )
  end

  def resolved(environment, limit) do
    Repo.all(
      from(a in AiProviderAlert,
        where: a.environment == ^environment and a.status == "resolved",
        order_by: [desc: a.resolved_at],
        limit: ^limit
      )
    )
  end

  def by_ids(ids),
    do: Repo.all(from(a in AiProviderAlert, where: a.id in ^ids, order_by: a.severity))

  def delivered(ids, now) do
    Repo.update_all(from(a in AiProviderAlert, where: a.id in ^ids),
      set: [delivery: "sent", notified_at: now]
    )
  end

  def undelivered(ids, delivery) when delivery in ~w(failed off) do
    Repo.update_all(from(a in AiProviderAlert, where: a.id in ^ids),
      set: [delivery: delivery]
    )
  end

  @doc "Whether a critical alert that is still open could not be sent."
  def undelivered?(environment) do
    Repo.exists?(
      from(a in AiProviderAlert,
        where:
          a.environment == ^environment and a.status == "open" and a.severity == "critical" and
            a.delivery == "failed"
      )
    )
  end

  def acknowledge(environment, id, %Account{id: account_id}, now) do
    with {:ok, id} <- Ecto.UUID.cast(id),
         %AiProviderAlert{status: "open"} = alert <-
           Repo.get_by(AiProviderAlert, id: id, environment: environment) do
      if alert.acknowledged_at,
        do: {:ok, alert},
        else:
          alert
          |> AiProviderAlert.changeset(%{acknowledged_at: now, acknowledged_by_id: account_id})
          |> Repo.update()
    else
      _ -> {:error, :not_found}
    end
  end
end
