defmodule StabileoInsights.Summary do
  @moduledoc """
  A browser sends a per-visit id prefixed `v-` until its user answers the usage notice,
  so `browsers` counts only the stable ids.

  Usage events carry no account, so `institution` narrows only what is counted from accounts:
  accounts, projects and the institutions table. `segment` narrows only usage events: a basic
  visit is 2D or 3D by the `dim3` its events carry, and one recorded before they carried it is
  plain `basic`.
  """

  import Ecto.Query

  alias StabileoAuth.Institutions
  alias StabileoInsights.FeedbackInbox
  alias StabileoRepo.{Features, Repo}

  alias StabileoRepo.Schemas.{
    Account,
    AccountMilestone,
    Consent,
    Institution,
    Project,
    Session,
    UsageEvent
  }

  @segments ~w(basic-2d basic-3d basic pro edu)
  @top_institutions 20

  @by_visit [
    {:tools, "tool.select", "tool"},
    {:diagrams, "diagram.show", "kind"},
    {:advanced, "advanced.open", "analysis"},
    {:examples, "example.open", "example"},
    {:exports, "export", "format"},
    {:step_methods, "steps.open", "method"},
    {:gate_actions, "gate.shown", "action"}
  ]

  @by_event [
    {:solve_outcomes, "solve", "outcome"},
    {:solve_dims, "solve", "dim3"}
  ]

  def segments, do: @segments

  def build(days) when is_integer(days) do
    now = DateTime.utc_now() |> DateTime.truncate(:second)
    build(%{since: DateTime.add(now, -days * 86_400), until: nil})
  end

  def build(opts) do
    since = opts[:since]
    now = DateTime.utc_now() |> DateTime.truncate(:second)
    until = opts[:until] || DateTime.add(now, 60)
    segment = if opts[:segment] in @segments, do: opts[:segment]
    institution = opts[:institution]
    all_events = from(e in UsageEvent, where: e.occurred_at < ^until)
    all_events = if since, do: where(all_events, [e], e.occurred_at >= ^since), else: all_events
    events = by_segment(all_events, segment)
    accounts = members(institution)

    %{
      days: span_days(since || first_event(all_events), min_time(until, now)),
      since: since,
      until: min_time(until, now),
      segment: segment,
      institution: institution && institution_ref(institution),
      visitors: visitors(events),
      usage: Map.put(usage(events), :modes, modes(all_events)),
      tutorials: tutorials(events),
      gate: %{
        asked: visits(from(e in events, where: e.name == "gate.shown")),
        passed: visits(from(e in events, where: e.name == "gate.passed"))
      },
      accounts: accounts(accounts, since, until),
      projects: projects(accounts),
      institutions: institutions(since, until),
      feedback: %{new: FeedbackInbox.count_new()}
    }
  end

  defp min_time(a, b), do: if(DateTime.compare(a, b) == :gt, do: b, else: a)

  defp first_event(events) do
    Repo.one(from(e in events, select: min(e.occurred_at))) || DateTime.utc_now()
  end

  defp span_days(since, until), do: max(1, ceil(DateTime.diff(until, since) / 86_400))

  defp members(nil), do: from(a in Account, select: a.id)
  defp members(institution_id), do: Institutions.members(institution_id)

  defp institution_ref(id) do
    case Repo.get(Institution, id) do
      %Institution{} = i -> %{id: i.id, name: i.name}
      nil -> %{id: id, name: nil}
    end
  end

  defmacrop segment_of(e) do
    quote do
      fragment(
        "CASE WHEN ? = 'basic' THEN CASE ?->>'dim3' WHEN 'true' THEN 'basic-3d' WHEN 'false' THEN 'basic-2d' ELSE 'basic' END ELSE ? END",
        unquote(e).app_mode,
        unquote(e).props,
        unquote(e).app_mode
      )
    end
  end

  defp by_segment(events, nil), do: events
  defp by_segment(events, segment), do: where(events, [e], segment_of(e) == ^segment)

  defp modes(events) do
    tagged =
      from(e in events,
        where: not is_nil(e.app_mode),
        select: %{
          segment: segment_of(e),
          visit: fragment("COALESCE(?, ?)", e.session_id, e.install_id)
        }
      )

    from(t in subquery(tagged),
      group_by: t.segment,
      select: {t.segment, count(t.visit, :distinct)}
    )
    |> top()
  end

  defp visits(query) do
    Repo.one(
      from(e in query,
        select: count(fragment("COALESCE(?, ?)", e.session_id, e.install_id), :distinct)
      )
    )
  end

  defp visitors(events) do
    solving = from(e in events, where: e.name == "solve")

    %{
      visits: visits(events),
      browsers:
        Repo.one(
          from(e in events,
            where: not like(e.install_id, "v-%"),
            select: count(e.install_id, :distinct)
          )
        ),
      visits_with_solve: visits(solving),
      solves: Repo.aggregate(solving, :count),
      daily: daily_visits(events)
    }
  end

  defp daily_visits(events) do
    from(e in events,
      group_by: fragment("date_trunc('day', ? - interval '3 hours')", e.occurred_at),
      order_by: fragment("date_trunc('day', ? - interval '3 hours')", e.occurred_at),
      select: %{
        day: fragment("date_trunc('day', ? - interval '3 hours')::date", e.occurred_at),
        visits: count(fragment("COALESCE(?, ?)", e.session_id, e.install_id), :distinct),
        solving:
          count(
            fragment(
              "DISTINCT CASE WHEN ? = 'solve' THEN COALESCE(?, ?) END",
              e.name,
              e.session_id,
              e.install_id
            )
          )
      }
    )
    |> Repo.all()
  end

  defp usage(events) do
    by_visit =
      Map.new(@by_visit, fn {key, name, prop} -> {key, prop_visits(events, name, prop)} end)

    by_event =
      Map.new(@by_event, fn {key, name, prop} -> {key, prop_events(events, name, prop)} end)

    by_visit
    |> Map.merge(by_event)
    |> Map.merge(%{
      versions: column_visits(events, :app_version),
      locales: column_visits(events, :locale)
    })
  end

  defp column_visits(events, column) do
    from(e in events,
      where: not is_nil(field(e, ^column)),
      group_by: field(e, ^column),
      select:
        {field(e, ^column),
         count(fragment("COALESCE(?, ?)", e.session_id, e.install_id), :distinct)}
    )
    |> top()
  end

  defp prop_values(events, name, prop) do
    from(e in events,
      where: e.name == ^name,
      select: %{
        value: fragment("?->>?", e.props, ^prop),
        visit: fragment("COALESCE(?, ?)", e.session_id, e.install_id)
      }
    )
  end

  defp prop_visits(events, name, prop) do
    from(v in subquery(prop_values(events, name, prop)),
      where: not is_nil(v.value),
      group_by: v.value,
      select: {v.value, count(v.visit, :distinct)}
    )
    |> top()
  end

  defp tutorials(events) do
    visits_by = fn name, prop ->
      from(v in subquery(prop_values(events, name, prop)),
        where: not is_nil(v.value),
        group_by: v.value,
        select: {v.value, count(v.visit, :distinct)}
      )
      |> Repo.all()
    end

    started = Map.new(visits_by.("tutorial.start", "tutorial"))
    done = Map.new(visits_by.("tutorial.done", "tutorial"))

    left =
      "tutorial.leave"
      |> visits_by.("at")
      |> Enum.flat_map(fn {at, n} ->
        case String.split(at, ":", parts: 2) do
          [id, card] -> [{id, %{card: card, count: n}}]
          _ -> []
        end
      end)
      |> Enum.group_by(&elem(&1, 0), &elem(&1, 1))

    (Map.keys(started) ++ Map.keys(done))
    |> Enum.uniq()
    |> Enum.map(fn id ->
      %{
        tutorial: id,
        started: Map.get(started, id, 0),
        done: Map.get(done, id, 0),
        left_at: left |> Map.get(id, []) |> Enum.sort_by(&{-&1.count, &1.card}) |> Enum.take(3)
      }
    end)
    |> Enum.sort_by(&{-&1.started, &1.tutorial})
  end

  defp prop_events(events, name, prop) do
    from(v in subquery(prop_values(events, name, prop)),
      where: not is_nil(v.value),
      group_by: v.value,
      select: {v.value, count()}
    )
    |> top()
  end

  defp top(query, limit \\ 12) do
    query
    |> Repo.all()
    |> Enum.sort_by(fn {label, n} -> {-n, label} end)
    |> Enum.take(limit)
    |> Enum.map(fn {label, n} -> %{label: label, count: n} end)
  end

  defp accounts(members, since, until) do
    now = DateTime.utc_now() |> DateTime.truncate(:second)
    scoped = from(a in Account, where: a.id in subquery(members))
    created = from(a in scoped, where: a.inserted_at < ^until)
    new = if since, do: where(created, [a], a.inserted_at >= ^since), else: created

    %{
      total: Repo.aggregate(scoped, :count),
      new: Repo.aggregate(new, :count),
      active_period: active_in(members, since, until),
      active_1d: active_since(scoped, now, 1),
      active_7d: active_since(scoped, now, 7),
      active_30d: active_since(scoped, now, 30),
      sign_ups: daily(new, :inserted_at),
      consents: consent_totals(members)
    }
  end

  defp active_in(members, since, until) do
    query =
      from(s in Session.lasting(Session),
        where: s.account_id in subquery(members) and s.inserted_at < ^until,
        select: count(s.account_id, :distinct)
      )

    query = if since, do: where(query, [s], s.inserted_at >= ^since), else: query
    Repo.one(query)
  end

  defp active_since(scoped, now, days) do
    cutoff = DateTime.add(now, -days * 86_400)
    Repo.aggregate(from(a in scoped, where: a.last_active_at >= ^cutoff), :count)
  end

  defp institutions(since, until) do
    membership =
      from(m in subquery(Institutions.membership()), where: not is_nil(m.institution_id))

    rows =
      from(m in membership,
        join: i in Institution,
        on: i.id == m.institution_id and i.is_active,
        join: a in Account,
        on: a.id == m.account_id,
        group_by: [i.id, i.name, i.kind, i.country],
        order_by: [desc: count(m.account_id), asc: i.name],
        limit: @top_institutions,
        select: %{
          id: i.id,
          name: i.name,
          kind: i.kind,
          country: i.country,
          accounts: count(m.account_id),
          new:
            filter(
              count(m.account_id),
              a.inserted_at < ^until and
                (is_nil(type(^since, :utc_datetime)) or
                   a.inserted_at >= type(^since, :utc_datetime))
            )
        }
      )
      |> Repo.all()

    ids = Enum.map(rows, & &1.id)
    active = per_institution(membership, ids, &active_query(&1, since, until))
    reached = milestones_by_institution(membership, ids)
    projects = projects_by_institution(membership, ids)

    Enum.map(rows, fn row ->
      Map.merge(row, %{
        active: Map.get(active, row.id, 0),
        solved: get_in(reached, [row.id, "first_analysis"]) || 0,
        saved: get_in(reached, [row.id, "first_save"]) || 0,
        exported: get_in(reached, [row.id, "first_export"]) || 0,
        projects: Map.get(projects, row.id, 0)
      })
    end)
  end

  defp per_institution(_membership, [], _query), do: %{}

  defp per_institution(membership, ids, query) do
    from(m in membership,
      where: m.institution_id in ^ids,
      join: x in subquery(query.(nil)),
      on: x.account_id == m.account_id,
      group_by: m.institution_id,
      select: {m.institution_id, count(m.account_id, :distinct)}
    )
    |> Repo.all()
    |> Map.new()
  end

  defp active_query(_, since, until) do
    query =
      from(s in Session.lasting(Session),
        where: s.inserted_at < ^until,
        distinct: true,
        select: %{account_id: s.account_id}
      )

    if since, do: where(query, [s], s.inserted_at >= ^since), else: query
  end

  defp projects_by_institution(_membership, []), do: %{}

  defp projects_by_institution(membership, ids) do
    from(m in membership,
      where: m.institution_id in ^ids,
      join: p in Project,
      on: p.account_id == m.account_id and p.is_active,
      group_by: m.institution_id,
      select: {m.institution_id, count(p.id)}
    )
    |> Repo.all()
    |> Map.new()
  end

  defp milestones_by_institution(_membership, []), do: %{}

  defp milestones_by_institution(membership, ids) do
    from(m in membership,
      where: m.institution_id in ^ids,
      join: ms in AccountMilestone,
      on: ms.account_id == m.account_id,
      group_by: [m.institution_id, ms.kind],
      select: {m.institution_id, ms.kind, count(ms.account_id, :distinct)}
    )
    |> Repo.all()
    |> Enum.reduce(%{}, fn {id, kind, n}, acc -> put_in(acc, [Access.key(id, %{}), kind], n) end)
  end

  defp consent_totals(members) do
    latest =
      from(c in Consent,
        where:
          c.kind in ["usage_analytics", "model_research"] and c.account_id in subquery(members),
        distinct: [c.account_id, c.kind],
        order_by: [asc: c.account_id, asc: c.kind, desc: c.revision]
      )

    usage_version = StabileoAuth.Consents.usage_version()

    counts =
      from(l in subquery(latest),
        where: l.granted,
        where: l.kind != "usage_analytics" or l.version >= ^usage_version,
        group_by: l.kind,
        select: {l.kind, count(l.id)}
      )
      |> Repo.all()
      |> Map.new()

    %{
      usage_analytics: Map.get(counts, "usage_analytics", 0),
      model_research: Map.get(counts, "model_research", 0)
    }
  end

  defp projects(members) do
    active = from(p in Project, where: p.is_active and p.account_id in subquery(members))

    %{
      total: Repo.aggregate(active, :count),
      accounts: Repo.one(from(p in active, select: count(p.account_id, :distinct))),
      by_mode: top(from(p in active, group_by: p.app_mode, select: {p.app_mode, count(p.id)})),
      limit: Features.cloud_projects_limit()
    }
  end

  defp daily(query, field) do
    from(r in query,
      group_by: fragment("date_trunc('day', ?)", field(r, ^field)),
      order_by: fragment("date_trunc('day', ?)", field(r, ^field)),
      select: %{day: fragment("date_trunc('day', ?)::date", field(r, ^field)), count: count(r.id)}
    )
    |> Repo.all()
  end
end
