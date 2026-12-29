defmodule StabileoInsights.SummaryTest do
  use StabileoRepo.DataCase, async: false

  alias StabileoAuth.Consents
  alias StabileoInsights.{FeedbackInbox, Summary, Usage}
  alias StabileoRepo.{Factory, Features}

  defp send_events(install, session, mode, events) do
    {:ok, _} =
      Usage.ingest(%{
        "install_id" => install,
        "session_id" => session,
        "app_mode" => mode,
        "app_version" => "0.3.0",
        "locale" => "es",
        "events" => Enum.map(events, fn {name, props} -> %{"name" => name, "props" => props} end)
      })
  end

  setup do
    {:ok, _} = Features.set_usage_telemetry_enabled(true)
    {:ok, _} = Features.set_cloud_projects_enabled(true)
    :ok
  end

  test "per walkthrough, the visits that started and finished it, and the cards most left on" do
    send_events("11111111-aaaa", "s-10000001", "basic", [
      {"tutorial.start", %{"tutorial" => "modelling-2d"}},
      {"tutorial.leave", %{"tutorial" => "modelling-2d", "at" => "modelling-2d:4", "card" => 4}},
      {"tutorial.start", %{"tutorial" => "modelling-2d"}},
      {"tutorial.done", %{"tutorial" => "modelling-2d"}}
    ])

    send_events("11111111-bbbb", "s-10000002", "basic", [
      {"tutorial.start", %{"tutorial" => "modelling-2d"}},
      {"tutorial.leave", %{"tutorial" => "modelling-2d", "at" => "modelling-2d:4", "card" => 4}}
    ])

    send_events("11111111-cccc", "s-10000003", "basic", [
      {"tutorial.start", %{"tutorial" => "modelling-2d"}},
      {"tutorial.leave", %{"tutorial" => "modelling-2d", "at" => "modelling-2d:2", "card" => 2}},
      {"tutorial.start", %{"tutorial" => "results"}},
      {"tutorial.done", %{"tutorial" => "results"}},
      {"tutorial.leave", %{"tutorial" => "results", "at" => "nonsense", "card" => 1}}
    ])

    assert Summary.build(30).tutorials == [
             %{
               tutorial: "modelling-2d",
               started: 3,
               done: 1,
               left_at: [%{card: "4", count: 2}, %{card: "2", count: 1}]
             },
             %{tutorial: "results", started: 1, done: 1, left_at: []}
           ]
  end

  test "a visit counts on its day in Buenos Aires, not in UTC" do
    at = fn time -> DateTime.new!(~D[2026-11-10], time, "Etc/UTC") end

    StabileoRepo.Repo.insert_all(StabileoRepo.Schemas.UsageEvent, [
      %{
        id: Ecto.UUID.generate(),
        install_id: "22222222-aaaa",
        session_id: "s-evening",
        name: "solve",
        props: %{},
        occurred_at: at.(~T[02:30:00]),
        inserted_at: at.(~T[02:30:00])
      },
      %{
        id: Ecto.UUID.generate(),
        install_id: "22222222-bbbb",
        session_id: "s-morning",
        name: "tool.select",
        props: %{},
        occurred_at: at.(~T[03:30:00]),
        inserted_at: at.(~T[03:30:00])
      }
    ])

    s =
      Summary.build(%{
        since: at.(~T[00:00:00]) |> DateTime.add(-86_400),
        until: at.(~T[23:00:00])
      })

    assert s.visitors.daily == [
             %{day: ~D[2026-11-09], visits: 1, solving: 1},
             %{day: ~D[2026-11-10], visits: 1, solving: 0}
           ]
  end

  test "usage counts visits, and calculations count calculations" do
    send_events("11111111-aaaa", "s-11111111", "basic", [
      {"diagram.show", %{"kind" => "moment"}},
      {"diagram.show", %{"kind" => "moment"}},
      {"diagram.show", %{"kind" => "moment"}},
      {"solve", %{"outcome" => "ok", "dim3" => false}},
      {"solve", %{"outcome" => "ok", "dim3" => false}}
    ])

    send_events("11111111-aaaa", "s-11111112", "pro", [
      {"diagram.show", %{"kind" => "moment"}},
      {"solve", %{"outcome" => "error", "dim3" => true}}
    ])

    send_events("v-33333333", "v-33333333", "basic", [
      {"tool.select", %{"tool" => "member"}},
      {"gate.shown", %{"action" => "save"}},
      {"gate.passed", %{"action" => "save"}}
    ])

    s = Summary.build(30)

    assert s.visitors.visits == 3
    assert s.visitors.browsers == 1
    assert s.visitors.visits_with_solve == 2
    assert s.visitors.solves == 3

    assert [%{visits: 3, solving: 2}] =
             Enum.map(s.visitors.daily, &Map.take(&1, [:visits, :solving]))

    assert s.usage.diagrams == [%{label: "moment", count: 2}]
    assert s.usage.tools == [%{label: "member", count: 1}]
    assert s.usage.solve_outcomes == [%{label: "ok", count: 2}, %{label: "error", count: 1}]
    assert s.usage.solve_dims == [%{label: "false", count: 2}, %{label: "true", count: 1}]

    assert s.usage.modes == [
             %{label: "basic", count: 2},
             %{label: "basic-2d", count: 1},
             %{label: "pro", count: 1}
           ]

    assert s.usage.locales == [%{label: "es", count: 3}]
    assert s.usage.gate_actions == [%{label: "save", count: 1}]
    assert s.gate == %{asked: 1, passed: 1}
  end

  test "accounts count sign-ups in the window, activity by last activity and current consents" do
    a = Factory.insert(:account)
    b = Factory.insert(:account)
    c = Factory.insert(:account)
    {:ok, _} = Consents.record(a, "usage_analytics", true)
    {:ok, _} = Consents.record(b, "usage_analytics", true)
    {:ok, _} = Consents.record(b, "usage_analytics", false)
    {:ok, _} = Consents.record(b, "model_research", true)
    {:ok, _} = StabileoAuth.Sessions.create_session(b, %{}, 3600)
    :ok = StabileoAuth.Accounts.touch_activity(a.id, "203.0.113.9")

    c
    |> Ecto.Changeset.change(
      last_active_at:
        DateTime.add(DateTime.utc_now(), -10 * 86_400, :second) |> DateTime.truncate(:second)
    )
    |> StabileoRepo.Repo.update!()

    s = Summary.build(30)

    assert s.accounts.total == 3
    assert s.accounts.new == 3
    assert s.accounts.active_1d == 1
    assert s.accounts.active_7d == 1
    assert s.accounts.active_30d == 2
    assert s.accounts.consents == %{usage_analytics: 1, model_research: 1}
    assert [%{count: 3}] = s.accounts.sign_ups
  end

  describe "modes" do
    setup do
      send_events("22222222-aaaa", "s-22222222", "basic", [
        {"tool.select", %{"tool" => "member", "dim3" => false}},
        {"solve", %{"outcome" => "ok", "dim3" => false}}
      ])

      send_events("22222222-aaaa", "s-22222223", "basic", [
        {"tool.select", %{"tool" => "node", "dim3" => true}},
        {"example.open", %{"example" => "3d-portal-frame", "dim3" => true}}
      ])

      send_events("22222222-aaaa", "s-22222224", "pro", [
        {"advanced.open", %{"analysis" => "modal", "dim3" => true}}
      ])

      :ok
    end

    test "basic splits into 2D and 3D by what its events say" do
      s = Summary.build(30)

      assert Enum.sort_by(s.usage.modes, & &1.label) == [
               %{label: "basic-2d", count: 1},
               %{label: "basic-3d", count: 1},
               %{label: "pro", count: 1}
             ]

      assert s.usage.examples == [%{label: "3d-portal-frame", count: 1}]
    end

    test "a segment narrows the visits and what was used, never the modes panel" do
      now = DateTime.utc_now()
      s = Summary.build(%{since: DateTime.add(now, -86_400), until: nil, segment: "basic-3d"})

      assert s.segment == "basic-3d"
      assert s.visitors.visits == 1
      assert s.usage.tools == [%{label: "node", count: 1}]
      assert s.usage.advanced == []
      assert length(s.usage.modes) == 3

      unknown = Summary.build(%{since: DateTime.add(now, -86_400), until: nil, segment: "nope"})
      assert unknown.segment == nil
      assert unknown.visitors.visits == 3
    end
  end

  test "a window that ended leaves out what came after it" do
    send_events("33333333-aaaa", "s-33333333", "basic", [{"tool.select", %{"tool" => "member"}}])
    _ = Factory.insert(:account)
    past = DateTime.add(DateTime.utc_now(), -86_400)

    s = Summary.build(%{since: DateTime.add(past, -86_400), until: past})

    assert s.visitors.visits == 0
    assert s.accounts.new == 0
    assert s.accounts.active_period == 0
  end

  describe "institutions" do
    setup do
      admin = Factory.insert(:admin)

      {:ok, uba} =
        StabileoAuth.Institutions.create(admin, %{
          "name" => "FIUBA",
          "kind" => "university",
          "domains" => ["fi.uba.ar"]
        })

      {:ok, acme} =
        StabileoAuth.Institutions.create(admin, %{"name" => "Acme", "kind" => "company"})

      a = Factory.insert(:account, email: "ana@fi.uba.ar")
      _b = Factory.insert(:account, email: "beto@alumnos.fi.uba.ar")
      c = Factory.insert(:account, email: "carla@gmail.com")
      {:ok, _} = StabileoAuth.Annotations.put(c, %{"institution_id" => acme.id}, admin)
      {:ok, _} = StabileoAuth.Sessions.create_session(a, %{}, 3600)
      {:ok, _} = Features.set_cloud_projects_limit(5)
      gzip = ~s({"a":1}) |> :zlib.gzip() |> Base.encode64()

      for name <- ["P1", "P2"] do
        {:ok, _} =
          StabileoProjects.Projects.create(a, %{
            "name" => name,
            "app_mode" => "basic",
            "content" => gzip
          })
      end

      StabileoRepo.Repo.insert!(%StabileoRepo.Schemas.AccountMilestone{
        account_id: a.id,
        kind: "first_analysis",
        occurred_at: DateTime.utc_now() |> DateTime.truncate(:second)
      })

      %{uba: uba, acme: acme}
    end

    test "counts each institution's accounts, by domain or assigned, with what they did", %{
      uba: uba,
      acme: acme
    } do
      s = Summary.build(30)

      assert [fiuba, acme_row] = s.institutions
      assert fiuba.id == uba.id
      assert fiuba.accounts == 2
      assert fiuba.new == 2
      assert fiuba.active == 1
      assert fiuba.solved == 1
      assert fiuba.saved == 0
      assert fiuba.projects == 2
      assert acme_row.id == acme.id
      assert acme_row.accounts == 1
    end

    test "an institution narrows the accounts, not the usage", %{uba: uba} do
      send_events("44444444-aaaa", "s-44444444", "basic", [{"tool.select", %{"tool" => "member"}}])

      s =
        Summary.build(%{
          since: DateTime.add(DateTime.utc_now(), -86_400),
          until: nil,
          institution: uba.id
        })

      assert s.institution == %{id: uba.id, name: "FIUBA"}
      assert s.accounts.total == 2
      assert s.accounts.new == 2
      assert s.accounts.active_period == 1
      assert s.visitors.visits == 1
    end
  end

  test "projects and feedback" do
    a = Factory.insert(:account)
    gzip = ~s({"a":1}) |> :zlib.gzip() |> Base.encode64()

    {:ok, _} =
      StabileoProjects.Projects.create(a, %{"name" => "P", "app_mode" => "pro", "content" => gzip})

    {:ok, _} = FeedbackInbox.create(%{"kind" => "idea", "message" => "More codes"}, nil, %{})

    s = Summary.build(30)

    assert s.projects == %{total: 1, accounts: 1, by_mode: [%{label: "pro", count: 1}], limit: 1}
    assert s.feedback.new == 1
  end
end
