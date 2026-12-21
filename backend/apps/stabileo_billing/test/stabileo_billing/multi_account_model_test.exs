defmodule StabileoBilling.MultiAccountModelTest do
  @moduledoc """
  Model-based histories over three accounts, two versions of the pack's price and a live balance,
  against a reference written apart from billing. Operations: buy a pack at either version, the
  same notification again, an older snapshot after the final one, a full or a partial refund
  through Paddle's notification, a refund whose answer is lost, a retry of it (refused without
  calling Paddle), and the late adjustment that settles it. After every operation the reference's
  balances, refund state and Paddle calls are compared with the database's, the live balance must
  not move, and the ledger must add up.

  Each history runs in its own sandbox, so a failing one is shrunk by dropping operations while it
  still fails; the failure prints the seed, the shortest history found and the command to repeat
  it. The short layer runs in every suite; `:exhaustive` runs long histories at night:
  `mix test test/stabileo_billing/multi_account_model_test.exs --only exhaustive`.
  """

  use ExUnit.Case, async: false

  import Ecto.Query

  import StabileoBilling.PaddleBuilder,
    only: [item: 2, txn: 1, notify: 3, adjustment: 3, customer: 2]

  alias Ecto.Adapters.SQL.Sandbox
  alias StabileoAi.Ledger
  alias StabileoRepo.{Factory, Repo}

  alias StabileoRepo.Schemas.{
    BillingIssue,
    BillingOrder,
    BillingPrice,
    BillingProviderPrice,
    BillingRefundRequest
  }

  @micros 10_000
  @versions %{1 => {1_000, 500, "pri_m_v1"}, 2 => {1_200, 600, "pri_m_v2"}}

  setup do
    config = Application.get_env(:stabileo_billing, :config)
    Application.put_env(:stabileo_billing, :config, Keyword.put(config, :provider, "paddle"))
    on_exit(fn -> Application.put_env(:stabileo_billing, :config, config) end)
    :ok
  end

  defp generate(seed, length) do
    :rand.seed(:exsss, {seed, 101, 7})

    for _ <- 1..length do
      case :rand.uniform(100) do
        n when n <= 30 -> {:buy, :rand.uniform(3), :rand.uniform(2)}
        n when n <= 40 -> {:again, :rand.uniform(12)}
        n when n <= 48 -> {:stale, :rand.uniform(12)}
        n when n <= 60 -> {:refund_full, :rand.uniform(12)}
        n when n <= 75 -> {:refund_partial, :rand.uniform(12), 10 * :rand.uniform(60)}
        n when n <= 85 -> {:lost_refund, :rand.uniform(12)}
        n when n <= 92 -> {:retry_refund, :rand.uniform(12)}
        _ -> {:late_adjustment, :rand.uniform(12)}
      end
    end
  end

  defp run_isolated(ops) do
    Task.async(fn ->
      owner = Sandbox.start_owner!(Repo, shared: false)

      try do
        run(ops)
      after
        Sandbox.stop_owner(owner)
      end
    end)
    |> Task.await(120_000)
  end

  defp run(ops) do
    {:ok, _} = StabileoRepo.Features.set_billing_enabled(true)
    :ok = StabileoBilling.Catalog.ensure_sandbox_catalog()
    policy = StabileoRepo.Features.ai_credit_policy("test") |> Map.put("top_ups", "anyone")
    {:ok, _} = StabileoRepo.Features.set_ai_credit_policy(policy, "test")
    StabileoRepo.Clock.set(~U[2026-12-22 12:00:00Z])
    prices = prices()
    {:ok, remote} = Agent.start_link(fn -> %{calls: 0, answer: :ok} end)
    paddle(remote)

    accounts =
      for i <- 1..3 do
        a = Factory.insert(:account)
        customer(a, "ctm_m_#{i}")
        a
      end

    live = hd(accounts)

    {:ok, _} =
      Repo.transaction(fn ->
        {:ok, _, _} =
          Ledger.post(Ledger.lock(live.id, "live"), "admin_grant", 500 * @micros, %{
            source: "model-live",
            external_id: "model-live"
          })
      end)

    admin = Factory.insert(:account)
    ctx = %{accounts: accounts, prices: prices, remote: remote, admin: admin}

    model = %{balances: %{1 => 0, 2 => 0, 3 => 0}, txns: %{}, calls: 0, bought: 0}

    Enum.reduce_while(Enum.with_index(ops, 1), {:ok, model}, fn {op, step}, {:ok, model} ->
      model = apply_op(op, model, ctx)

      case check(model, ctx, live) do
        :ok -> {:cont, {:ok, model}}
        {:mismatch, what} -> {:halt, {:failed, step, op, what}}
      end
    end)
  end

  defp prices do
    v1 = StabileoBilling.DataCase.price("credits_500")

    v2 =
      Repo.insert!(%BillingPrice{
        product_id: v1.product_id,
        version:
          (Repo.one(
             from(p in BillingPrice,
               where: p.product_id == ^v1.product_id,
               select: max(p.version)
             )
           ) || 1) + 1,
        currency: "USD",
        unit_amount: 1_200,
        credits: 600,
        credit_expiry: "never"
      })
      |> Repo.preload(:product)

    for {price, ext} <- [{v1, "pri_m_v1"}, {v2, "pri_m_v2"}] do
      Repo.insert!(%BillingProviderPrice{
        price_id: price.id,
        provider: "paddle",
        mode: "test",
        external_product_id: "pro_" <> ext,
        external_price_id: ext
      })
    end

    %{1 => v1, 2 => v2}
  end

  defp paddle(remote) do
    StabileoBilling.HttpStub.put(fn :post, "/adjustments", _body ->
      state = Agent.get_and_update(remote, &{&1, %{&1 | calls: &1.calls + 1}})

      case state.answer do
        :lost ->
          {:error, :timeout}

        :ok ->
          {:ok, 201,
           %{
             "data" => %{
               "id" => "adj_m_remote_#{state.calls + 1}",
               "status" => "pending_approval"
             }
           }}
      end
    end)
  end

  defp payload(model, n, status, at) do
    t = model.txns[n]
    {amount, _credits, ext} = @versions[t.version]

    txn(
      id: "txn_m_#{n}",
      customer: "ctm_m_#{t.who}",
      items: [item(ext, %BillingPrice{unit_amount: amount, currency: "USD", interval: nil})],
      order: t.order,
      status: status,
      updated_at: at,
      billed_at: ~U[2026-12-22 11:00:00Z]
    )
  end

  defp apply_op({:buy, who, version}, model, ctx) do
    n = model.bought + 1
    account = Enum.at(ctx.accounts, who - 1)
    {_amount, credits, _ext} = @versions[version]

    order =
      Repo.insert!(%BillingOrder{
        account_id: account.id,
        price_id: ctx.prices[version].id,
        provider: "paddle",
        mode: "test",
        kind: "credit_pack",
        status: "open"
      })

    model = %{
      model
      | bought: n,
        txns:
          Map.put(model.txns, n, %{
            who: who,
            version: version,
            order: order,
            refunded: 0,
            taken: 0,
            inflight: false
          })
    }

    {:ok, :processed} =
      notify(
        "transaction.completed",
        payload(model, n, "completed", ~U[2026-12-22 11:00:00Z]),
        "evt_m_buy_#{n}"
      )

    update_in(model.balances[who], &(&1 + credits * @micros))
  end

  defp apply_op({:again, n}, model, _ctx) when is_map_key(model.txns, n) do
    {:ok, _} =
      notify(
        "transaction.completed",
        payload(model, n, "completed", ~U[2026-12-22 11:00:00Z]),
        "evt_m_again_#{n}_#{System.unique_integer([:positive])}"
      )

    model
  end

  defp apply_op({:stale, n}, model, _ctx) when is_map_key(model.txns, n) do
    {:ok, _} =
      notify(
        "transaction.updated",
        payload(model, n, "paid", ~U[2026-12-22 10:59:00Z]),
        "evt_m_stale_#{n}_#{System.unique_integer([:positive])}"
      )

    model
  end

  defp apply_op({:refund_full, n}, model, _ctx) when is_map_key(model.txns, n) do
    t = model.txns[n]

    if t.refunded == 0 and not t.inflight,
      do: approve(model, n, "adj_m_full_#{n}", "full", total(t)),
      else: model
  end

  defp apply_op({:refund_partial, n, cents}, model, _ctx) when is_map_key(model.txns, n) do
    t = model.txns[n]

    if not t.inflight and t.refunded + cents < total(t),
      do: approve(model, n, "adj_m_part_#{n}_#{t.refunded}_#{cents}", "partial", cents),
      else: model
  end

  defp apply_op({:lost_refund, n}, model, ctx) when is_map_key(model.txns, n) do
    t = model.txns[n]

    if t.refunded == 0 and not t.inflight do
      Agent.update(ctx.remote, &%{&1 | answer: :lost})
      txn = Repo.get_by!(StabileoRepo.Schemas.BillingTransaction, external_id: "txn_m_#{n}")

      {:error, :billing_refund_uncertain} =
        StabileoBilling.Admin.refund(ctx.admin, txn.id, %{
          "type" => "full",
          "reason" => "model: lost answer"
        })

      Agent.update(ctx.remote, &%{&1 | answer: :ok})
      %{model | calls: model.calls + 1, txns: Map.put(model.txns, n, %{t | inflight: true})}
    else
      model
    end
  end

  defp apply_op({:retry_refund, n}, model, ctx) when is_map_key(model.txns, n) do
    if model.txns[n].inflight do
      txn = Repo.get_by!(StabileoRepo.Schemas.BillingTransaction, external_id: "txn_m_#{n}")

      {:error, :billing_refund_in_flight} =
        StabileoBilling.Admin.refund(ctx.admin, txn.id, %{
          "type" => "full",
          "reason" => "model: retry"
        })
    end

    model
  end

  defp apply_op({:late_adjustment, n}, model, _ctx) when is_map_key(model.txns, n) do
    t = model.txns[n]

    if t.inflight,
      do: approve(model, n, "adj_m_late_#{n}", "full", total(t)) |> clear_inflight(n),
      else: model
  end

  defp apply_op(_op, model, _ctx), do: model

  defp clear_inflight(model, n), do: put_in(model.txns[n].inflight, false)

  defp total(%{version: v}), do: elem(@versions[v], 0)

  defp approve(model, n, adj_id, type, cents) do
    t = model.txns[n]

    {:ok, _} =
      notify(
        "adjustment.updated",
        adjustment(adj_id, "txn_m_#{n}",
          amount: cents,
          type: type,
          status: "approved",
          customer: "ctm_m_#{t.who}"
        ),
        "evt_#{adj_id}"
      )

    {_amount, credits, _} = @versions[t.version]
    granted = credits * @micros
    take = min(div(granted * cents, total(t)), granted - t.taken)
    take = if t.refunded + cents == total(t), do: granted - t.taken, else: take

    model
    |> put_in([:txns, n], %{t | refunded: t.refunded + cents, taken: t.taken + take})
    |> update_in([:balances, t.who], &(&1 - take))
  end

  defp check(model, ctx, live) do
    actual =
      for {a, i} <- Enum.with_index(ctx.accounts, 1),
          into: %{},
          do: {i, Ledger.balance(a.id, "test")}

    open =
      Repo.all(
        from(r in BillingRefundRequest,
          where: r.status in ["requested", "uncertain"],
          select: r.transaction_id
        )
      )

    inflight = Enum.count(model.txns, fn {_, t} -> t.inflight end)
    calls = Agent.get(ctx.remote, & &1.calls)

    issues =
      Repo.all(
        from(i in BillingIssue,
          where: i.status == "open" and i.kind != "refund_unrecovered",
          select: i.kind
        )
      )

    cond do
      actual != model.balances ->
        {:mismatch, {:balances, actual, model.balances}}

      Ledger.balance(live.id, "live") != 500 * @micros ->
        {:mismatch, :live_moved}

      length(open) != inflight or length(open) != length(Enum.uniq(open)) ->
        {:mismatch, {:open_refunds, length(open), inflight}}

      calls != model.calls ->
        {:mismatch, {:paddle_calls, calls, model.calls}}

      issues != [] ->
        {:mismatch, {:issues, issues}}

      not conserved?(ctx.accounts) ->
        {:mismatch, :ledger_does_not_add_up}

      true ->
        :ok
    end
  end

  defp conserved?(accounts) do
    Enum.all?(accounts, fn a ->
      sum =
        Repo.one(
          from(e in StabileoRepo.Schemas.AiLedgerEntry,
            where: e.account_id == ^a.id and e.mode == "test",
            select: coalesce(sum(e.amount_micros), 0)
          )
        )

      to_int(sum) == Ledger.balance(a.id, "test")
    end)
  end

  defp to_int(%Decimal{} = d), do: Decimal.to_integer(d)
  defp to_int(n), do: n

  defp shrink(ops) do
    shorter =
      Enum.find_value(0..(length(ops) - 1), fn i ->
        candidate = List.delete_at(ops, i)
        if match?({:failed, _, _, _}, run_isolated(candidate)), do: candidate
      end)

    if shorter, do: shrink(shorter), else: ops
  end

  defp verify(seed, length) do
    ops = generate(seed, length)

    case run_isolated(ops) do
      {:ok, _model} ->
        :ok

      {:failed, step, op, what} ->
        minimal = shrink(Enum.take(ops, step))

        flunk("""
        seed #{seed}, length #{length}: step #{step} #{inspect(op)} gave #{inspect(what)}
        shortest failing history (#{length(minimal)} operations): #{inspect(minimal)}
        repeat: INST=… mix test test/stabileo_billing/multi_account_model_test.exs
        """)
    end
  end

  test "short histories: 40 seeds of 30 operations agree with the reference after every operation" do
    for seed <- 1..40, do: verify(seed, 30)
  end

  test "a history runs alone in its own sandbox: two of them never see each other" do
    ops = [{:buy, 1, 1}, {:again, 1}, {:stale, 1}, {:buy, 2, 2}]
    assert {:ok, model} = run_isolated(ops)
    assert model.balances == %{1 => 500 * @micros, 2 => 600 * @micros, 3 => 0}
    assert {:ok, again} = run_isolated(ops)
    assert again.balances == model.balances
  end

  for chunk <- 0..9 do
    @tag :exhaustive
    @tag timeout: :infinity
    test "long histories, seeds #{chunk * 10 + 1000} to #{chunk * 10 + 1009}: 300 operations each" do
      for seed <- (unquote(chunk) * 10 + 1000)..(unquote(chunk) * 10 + 1009),
          do: verify(seed, 300)
    end
  end
end
