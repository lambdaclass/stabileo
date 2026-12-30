defmodule StabileoAi.LimitsTest do
  use StabileoAi.ConnCase, async: false

  import Ecto.Query, only: [from: 2]
  import ExUnit.CaptureLog

  alias StabileoAi.{Limits, Monitor, OpenRouterSim, ProviderWorld}
  alias StabileoAuth.Sessions
  alias StabileoRepo.Schemas.{AdminAction, AiLimitChange, AiProviderReading, Session}

  @usd 1_000_000
  @t0 ~U[2026-12-30 12:00:00Z]
  @own "https://openrouter.ai/api/v1/key"
  @managed "https://openrouter.ai/api/v1/keys/0123456789abcdef0123456789abcdef"

  setup do
    ProviderWorld.put_key("sk-or-secret-one")
    ProviderWorld.start()
    OpenRouterSim.put_config()
    sim = start_supervised!({OpenRouterSim, limit: 250, used: 60})
    ProviderWorld.simulate(sim)

    on_exit(fn ->
      ProviderWorld.reset_config()
      OpenRouterSim.reset_config()
    end)

    admin = Factory.insert(:admin)
    %{sim: sim, admin: admin, session: signed_in(admin, @t0)}
  end

  defp signed_in(admin, at) do
    {:ok, session} = Sessions.create_session(admin)
    Repo.update_all(from(s in Session, where: s.id == ^session.id), set: [authenticated_at: at])
    session.id
  end

  defp change(ctx, to, opts \\ []) do
    attrs = %{
      "environment" => "test",
      "currency" => "usd",
      "expected_limit_micros" => Keyword.get(opts, :from, 250) * @usd,
      "limit_micros" => round(to * @usd)
    }

    Limits.change(ctx.admin, ctx.session, attrs, Keyword.get(opts, :at, @t0))
  end

  defp rows, do: Repo.all(from(c in AiLimitChange, order_by: [c.requested_at, c.inserted_at]))
  defp actions, do: Repo.all(from(a in AdminAction, order_by: [a.inserted_at, a.action]))
  defp later(seconds), do: DateTime.add(@t0, seconds, :second)

  describe "a change" do
    test "is sent once, with the limit and nothing else, and counts when OpenRouter says so",
         %{sim: sim, admin: admin} = ctx do
      assert {:ok, %AiLimitChange{status: "confirmed"}} = change(ctx, 300.5)

      assert OpenRouterSim.changes(sim) == [%{limit: 300.5}]
      assert OpenRouterSim.limit(sim) == 300.5

      assert [
               {:get, @own, _},
               {:get, @managed, _},
               {:patch, @managed, _},
               {:get, @managed, _} | _
             ] =
               for(
                 {method, url, credential, _} <- OpenRouterSim.asked(sim),
                 do: {method, url, credential}
               )

      assert [row] = rows()
      assert row.environment == "test"
      assert row.origin == "admin"
      assert row.admin_id == admin.id
      assert row.previous_micros == 250 * @usd
      assert row.requested_micros == 300_500_000
      assert row.found_micros == 300_500_000
      assert row.reset == "monthly"
      assert row.period_on == ~D[2026-12-01]
      assert row.requested_at == @t0
      assert row.settled_at == @t0

      assert [asked, settled] = actions()
      assert asked.action == "ai.limit"

      assert asked.details == %{
               "environment" => "test",
               "from" => 250_000_000,
               "to" => 300_500_000
             }

      assert settled.action == "ai.limit_settled"
      assert settled.admin_id == admin.id
      assert settled.details["status"] == "confirmed"

      assert [%{limit_micros: 300_500_000}] = Repo.all(AiProviderReading)

      ProviderWorld.deliver()
      assert [%{to: :main, title: title, body: body}] = ProviderWorld.messages()
      assert title =~ "límite cambiado"
      assert body =~ "de USD 250.00 a USD 300.50"
    end

    test "is for the people the server lists, whatever the case of their email", ctx do
      stranger = Factory.insert(:admin, email: "stranger@example.com")

      assert {:error, :ai_limit_not_allowed} =
               change(%{ctx | admin: stranger, session: signed_in(stranger, @t0)}, 300)

      OpenRouterSim.put_config(admins: nil)
      assert {:error, :ai_limit_not_allowed} = change(ctx, 300)

      OpenRouterSim.put_config(admins: "ADMIN@example.com")
      assert {:ok, %{status: "confirmed"}} = change(ctx, 300)
      assert [_only] = rows()
    end

    test "asks for a sign-in of the last quarter of an hour, which refreshing does not renew",
         ctx do
      old = signed_in(ctx.admin, later(-901))
      assert {:error, :reauthenticate} = change(%{ctx | session: old}, 300)

      {:ok, refreshed} = old |> Sessions.get_session() |> Sessions.rotate_session()
      assert refreshed.authenticated_at == later(-901)
      assert {:error, :reauthenticate} = change(%{ctx | session: refreshed.id}, 300)

      before = signed_in(ctx.admin, nil)
      assert {:error, :reauthenticate} = change(%{ctx | session: before}, 300)
      assert rows() == []
      assert OpenRouterSim.asked(ctx.sim) == []
    end

    test "needs a credential, the key it is for and an authorised maximum", ctx do
      for missing <- [:credential, :key_hash, :max_usd] do
        OpenRouterSim.put_config([{missing, nil}])
        refute Limits.ready?()
        assert {:error, :ai_limits_not_configured} = change(ctx, 300)
      end

      for bad <- ["", "a lot", "-5", "0", "1e9", "500 usd"] do
        OpenRouterSim.put_config(max_usd: bad)
        assert Limits.maximum() == nil
      end

      OpenRouterSim.put_config(key_hash: "../credits")
      assert {:error, :ai_limits_not_configured} = change(ctx, 300)
      assert OpenRouterSim.asked(ctx.sim) == []
    end

    test "takes an amount in whole cents, over zero and under the maximum, for this environment",
         ctx do
      valid = %{
        "environment" => "test",
        "currency" => "usd",
        "expected_limit_micros" => 250 * @usd,
        "limit_micros" => 300 * @usd
      }

      for {field, value} <- [
            {"limit_micros", nil},
            {"limit_micros", "300"},
            {"limit_micros", 300.0},
            {"limit_micros", 0},
            {"limit_micros", -1 * @usd},
            {"limit_micros", 300 * @usd + 1},
            {"limit_micros", 250 * @usd},
            {"limit_micros", 500 * @usd + 10_000},
            {"currency", "ars"},
            {"currency", nil},
            {"environment", "production"},
            {"environment", nil},
            {"expected_limit_micros", "250"}
          ] do
        assert {:error, {:validation, errors}} =
                 Limits.change(ctx.admin, ctx.session, Map.put(valid, field, value), @t0)

        assert Map.keys(errors) == [String.to_atom(field)], "#{field} #{inspect(value)}"
      end

      assert {:error, {:validation, %{expected_limit_micros: _}}} =
               Limits.change(
                 ctx.admin,
                 ctx.session,
                 Map.delete(valid, "expected_limit_micros"),
                 @t0
               )

      assert rows() == []
      assert {:ok, _} = Limits.change(ctx.admin, ctx.session, valid, @t0)
    end

    test "is not sent when somebody changed the limit since it was shown", ctx do
      OpenRouterSim.set(ctx.sim, limit: 400)
      assert {:error, :ai_limit_changed} = change(ctx, 300)
      assert OpenRouterSim.changes(ctx.sim) == []

      assert [%{status: "refused", failure: "changed", found_micros: 400_000_000, sent_at: nil}] =
               rows()

      ProviderWorld.deliver()
      assert ProviderWorld.messages() == []
      assert {:ok, %{status: "confirmed"}} = change(ctx, 450, from: 400)
    end

    test "cannot lower it under what is used plus the reserve", ctx do
      OpenRouterSim.set(ctx.sim, used: 200)
      assert Limits.reserve(@t0) == 2 * @usd

      for low <- [100, 200, 201.99] do
        assert {:error, :ai_limit_too_low} = change(ctx, low)
      end

      assert OpenRouterSim.changes(ctx.sim) == []
      assert {:ok, %{status: "confirmed"}} = change(ctx, 202)
    end

    test "can raise one that already ran out, even if it stays short", ctx do
      OpenRouterSim.set(ctx.sim, used: 251)
      assert {:ok, %{status: "confirmed"}} = change(ctx, 251)
    end

    test "can put a limit on a key without one, over what it has used", ctx do
      OpenRouterSim.set(ctx.sim, limit: nil, reset: nil, used: 60)

      attrs = %{
        "environment" => "test",
        "currency" => "usd",
        "expected_limit_micros" => nil,
        "limit_micros" => 400 * @usd
      }

      assert {:error, :ai_limit_too_low} = Limits.change(ctx.admin, ctx.session, attrs, @t0)
      OpenRouterSim.set(ctx.sim, reset: "monthly")

      assert {:ok, %{status: "confirmed", previous_micros: nil}} =
               Limits.change(ctx.admin, ctx.session, attrs, @t0)
    end

    test "is not sent to a key that is not the one in use, nor to one that cannot be read", ctx do
      OpenRouterSim.set(ctx.sim, managed_label: "sk-or-v1-other")
      assert {:error, :ai_limit_wrong_key} = change(ctx, 300)
      OpenRouterSim.set(ctx.sim, managed_label: nil, label: nil)
      assert {:error, :ai_limit_wrong_key} = change(ctx, 300)
      OpenRouterSim.set(ctx.sim, readable: false)
      assert {:error, :ai_limit_unread} = change(ctx, 300)
      assert OpenRouterSim.changes(ctx.sim) == []
      assert Enum.map(rows(), & &1.failure) |> Enum.sort() == ["unread", "wrong_key", "wrong_key"]
    end

    test "that OpenRouter refuses is not made and is not sent again", ctx do
      refusals = [
        {401, "credential"},
        {403, "credential"},
        {404, "credential"},
        {409, "conflict"},
        {429, "rate_limited"},
        {400, "invalid_request"}
      ]

      for {{status, reason}, second} <- Enum.with_index(refusals) do
        OpenRouterSim.set(ctx.sim, mode: {:refuses, status}, asked: [])
        assert {:error, :ai_limit_not_made} = change(ctx, 300, at: later(second))
        assert length(OpenRouterSim.changes(ctx.sim)) == 1
        assert List.last(rows()).failure == reason
      end

      assert OpenRouterSim.limit(ctx.sim) == 250
      assert Enum.all?(rows(), &(&1.status == "failed"))
    end
  end

  describe "a change whose answer is lost" do
    test "is read again, and counts if it was made", ctx do
      OpenRouterSim.set(ctx.sim, mode: :answer_lost)
      assert {:ok, %{status: "confirmed"}} = change(ctx, 300)
      assert length(OpenRouterSim.changes(ctx.sim)) == 1
    end

    test "stays open while nothing can be read, blocks another, and is settled by reading", ctx do
      sim = ctx.sim
      test = self()

      ProviderWorld.set(key: nil)

      StabileoAi.ProviderHttpStub.stub(fn request ->
        answer = OpenRouterSim.answer(sim, request)
        if request.method == :patch, do: OpenRouterSim.set(sim, readable: false)
        send(test, request.method)
        answer
      end)

      OpenRouterSim.set(sim, mode: :answer_lost)
      assert {:ok, %{status: "uncertain"}} = change(ctx, 300)
      assert [%{status: "uncertain", settled_at: nil}] = rows()
      assert {:error, :ai_limit_busy} = change(ctx, 320)
      assert Enum.map(actions(), & &1.action) == ["ai.limit"]

      :ok = Limits.settle_open(later(60))
      assert [%{status: "uncertain"}] = rows()

      StabileoAi.ProviderHttpStub.stub(&OpenRouterSim.answer(sim, &1))
      OpenRouterSim.set(sim, readable: true)
      :ok = Limits.settle_open(later(120))
      assert [%{status: "confirmed", settled_at: at}] = rows()
      assert at == later(120)
      assert Enum.map(actions(), & &1.action) == ["ai.limit", "ai.limit_settled"]
      assert length(OpenRouterSim.changes(sim)) == 1
    end

    test "is given up after three minutes when the limit is still the old one", ctx do
      OpenRouterSim.set(ctx.sim, mode: :not_made)
      assert {:ok, %{status: "uncertain"}} = change(ctx, 300)
      :ok = Monitor.tick(later(120))
      assert [%{status: "uncertain"}] = rows()
      :ok = Monitor.tick(later(180))
      assert [%{status: "failed", failure: "not_made", found_micros: 250_000_000}] = rows()
      assert length(OpenRouterSim.changes(ctx.sim)) == 1

      ProviderWorld.deliver()
      assert Enum.any?(ProviderWorld.messages(), &(&1.title =~ "límite sin cambiar"))

      OpenRouterSim.set(ctx.sim, mode: :works)
      assert {:ok, %{status: "confirmed"}} = change(ctx, 300, at: later(200))
    end

    test "gives way to another amount somebody set meanwhile", ctx do
      OpenRouterSim.set(ctx.sim, mode: :not_made)
      assert {:ok, %{status: "uncertain"}} = change(ctx, 300)
      OpenRouterSim.set(ctx.sim, limit: 275)
      :ok = Limits.settle_open(later(60))
      assert [%{status: "superseded", found_micros: 275_000_000}] = rows()
      assert OpenRouterSim.limit(ctx.sim) == 275
    end

    test "is said to be unconfirmed after an hour without a reading", ctx do
      OpenRouterSim.set(ctx.sim, mode: :not_made)
      assert {:ok, %{status: "uncertain"}} = change(ctx, 300)
      OpenRouterSim.set(ctx.sim, readable: false)
      :ok = Limits.settle_open(later(3_599))
      assert [%{status: "uncertain"}] = rows()
      :ok = Limits.settle_open(later(3_600))
      assert [%{status: "failed", failure: "unconfirmed"}] = rows()
    end
  end

  test "one a server left before sending is closed, and is not sent if that server comes back",
       ctx do
    {:ok, change} = Limits.claim("admin", 250 * @usd, 300 * @usd, @t0, ctx.admin.id)
    :ok = Limits.settle_open(later(60))
    assert Repo.reload!(change).status == "pending"
    :ok = Limits.settle_open(later(90))
    assert %{status: "refused", failure: "interrupted"} = Repo.reload!(change)

    assert %{status: "refused", failure: "interrupted", sent_at: nil} =
             Limits.carry_out(change, later(95), fn _key -> :ok end)

    assert OpenRouterSim.changes(ctx.sim) == []
  end

  test "a go-between of ours takes the place of OpenRouter's credential, and each goes only to its own address",
       ctx do
    gateway = "https://limits.test/production"
    OpenRouterSim.put_config(gateway_url: gateway, gateway_token: "gateway-secret")
    assert Limits.access(ctx.admin, ctx.session, @t0).via == "gateway"
    assert {:ok, %{status: "confirmed"}} = change(ctx, 300)

    for {_method, url, credential, _body} <- OpenRouterSim.asked(ctx.sim) do
      expected = if url == gateway, do: "Bearer gateway-secret", else: "Bearer sk-or-secret-one"
      assert credential == expected
      assert url in [gateway, @own]
    end

    OpenRouterSim.put_config(
      credential: nil,
      gateway_url: "http://limits.test/production",
      gateway_token: "gateway-secret"
    )

    refute Limits.ready?()
  end

  test "no credential, address or word of OpenRouter's reaches a log, a row or a message", ctx do
    log =
      capture_log(fn ->
        OpenRouterSim.set(ctx.sim, mode: {:refuses, 400})
        change(ctx, 300)
        OpenRouterSim.set(ctx.sim, mode: :not_made)
        change(ctx, 300)
        Monitor.tick(later(200))
        ProviderWorld.deliver()
      end)

    text = inspect({rows(), actions(), ProviderWorld.messages(), log}, limit: :infinity)
    for secret <- ["limits-secret", "sk-or-", OpenRouterSim.hash()], do: refute(text =~ secret)
  end
end
