defmodule StabileoBilling.RandomTimelineTest do
  @moduledoc """
  Random timelines of one account under a controlled clock: renewals delivered before, during or
  after their period, packs, full refunds and chargebacks (some before the credits start), their
  reversals and the staff's restorations, a cancellation, resends of the same transaction with a
  later `updated_at`, the clock moving on, and AI work paid from holds: reservations, steps
  charged on the sandbox AI route, holds closed or left to run out.

  A reference written apart from billing says, at every step, what the account can spend: the sum
  of the grants in force at that instant, less what was taken back and what was spent from them
  (spent from the grant that ends first, then the oldest), and what is held: what open holds in
  time have left. It also says when a reservation must fit and when a step must be refused. After
  every step the ledger is
  also checked on its own: the balance is the sum of its entries, a positive balance is the sum of
  the open lots, each lot's allocations add up to what it holds, and waiting grants are never in the
  balance. Sequences come from a fixed seed.
  """

  use StabileoBilling.DataCase, async: false

  import StabileoBilling.PaddleBuilder
  import StabileoBilling.SpendHelpers, only: [quote!: 2, reserve: 2, conserved!: 1]

  alias StabileoAi.Ledger
  alias StabileoBilling.{Events, Fulfillment, SandboxAi, Spend}
  alias StabileoRepo.Clock

  alias StabileoRepo.Schemas.{
    AiCreditAllocation,
    AiCreditLot,
    AiLedgerEntry,
    AiScheduledGrant,
    BillingAdjustment,
    BillingEvent
  }

  @t0 ~U[2027-09-01 00:00:00Z]
  @day 86_400
  @timelines 40
  @steps 36
  @plan 1_000
  @pack 500

  setup do
    use_provider("paddle")
    :rand.seed(:exsss, {2026, 12, 19})

    {:ok,
     pro: price("pro") |> link_price("pri_pro"),
     pack: price("credits_500") |> link_price("pri_pack")}
  end

  defp at(days), do: DateTime.add(@t0, days * @day)
  defp period(k), do: {at(30 * k), at(30 * (k + 1))}

  defp micros(n), do: n * StabileoBilling.credit_micros()

  defp later?(a, b), do: DateTime.compare(a, b) == :gt

  defp ends(%{finish: nil}, _cancel), do: nil
  defp ends(%{finish: f}, nil), do: f

  defp ends(%{start: s, finish: f}, c),
    do: if(later?(c, s), do: Enum.min([f, c], DateTime), else: s)

  defp in_force?(g, now, c) do
    e = ends(g, c)
    not later?(g.start, now) and (is_nil(e) or later?(e, now))
  end

  defp expected(model, now),
    do:
      model.grants
      |> Enum.filter(&in_force?(&1, now, model.cancel))
      |> Enum.map(&(&1.amount - &1.taken - &1.used))
      |> Enum.sum()

  defp left_in(g, now, c) do
    cond do
      g.finish && c && not later?(c, g.start) -> 0
      later?(g.start, now) -> g.amount - g.taken - g.used
      in_force?(g, now, c) -> g.amount - g.taken - g.used
      true -> 0
    end
  end

  defp deliver(type, data),
    do: notify(type, data, "evt_" <> Integer.to_string(System.unique_integer([:positive])))

  defp settle do
    for _ <- 1..3 do
      Repo.all(from(e in BillingEvent, where: e.status in ["received", "failed"], select: e.id))
      |> Enum.each(&Events.process/1)
    end
  end

  defp step(:advance, s, _ctx) do
    days = Enum.random([1, 5, 12, 20])
    Clock.set(DateTime.add(Clock.utc_now(), days * @day))
    s
  end

  defp step(:renewal, s, ctx) do
    k = Enum.random(1..3)
    {from, to} = period(k)
    id = "txn_#{ctx.n}_p#{k}"

    if Map.has_key?(s.txns, id) do
      s
    else
      deliver("transaction.completed", renewal_txn(ctx, id, {from, to}, Clock.utc_now()))
      grant = %{start: from, finish: to, amount: micros(@plan), taken: 0, used: 0}

      grants =
        if s.model.cancel && not later?(s.model.cancel, from),
          do: s.model.grants,
          else: s.model.grants ++ [Map.put(grant, :txn, id)]

      %{s | txns: Map.put(s.txns, id, {:period, from, to}), model: %{s.model | grants: grants}}
    end
  end

  defp step(:pack, s, ctx) do
    id = "txn_#{ctx.n}_pack#{map_size(s.txns)}"
    order = order(ctx.account, ctx.pack, "credit_pack")

    deliver(
      "transaction.completed",
      txn(
        id: id,
        customer: ctx.customer,
        order: order,
        items: [item("pri_pack", ctx.pack)],
        updated_at: Clock.utc_now()
      )
    )

    grant = %{
      start: Clock.utc_now(),
      finish: nil,
      amount: micros(@pack),
      taken: 0,
      used: 0,
      txn: id
    }

    %{s | txns: Map.put(s.txns, id, :pack), model: %{s.model | grants: s.model.grants ++ [grant]}}
  end

  defp step(:resend_adjusted, s, ctx) do
    adjusted =
      Enum.filter(s.txns, fn {id, v} ->
        match?({:period, _, _}, v) and Map.has_key?(s.adjusted, id)
      end)

    if adjusted == [], do: s, else: resend(s, ctx, adjusted)
  end

  defp step(:replay_all, s, ctx) do
    for {id, {:period, from, to}} <- s.txns,
        do:
          deliver(
            "transaction.completed",
            renewal_txn(ctx, id, {from, to}, DateTime.add(Clock.utc_now(), 9))
          )

    s
  end

  defp step(:resend, s, ctx),
    do: resend(s, ctx, Enum.filter(s.txns, fn {_, v} -> match?({:period, _, _}, v) end))

  defp step(:annul_future, s, ctx) do
    now = Clock.utc_now()

    future =
      Enum.filter(
        s.model.grants,
        &(&1[:txn] && later?(&1.start, now) && not Map.has_key?(s.adjusted, &1.txn))
      )

    if future == [], do: s, else: step(Enum.random([:refund, :chargeback]), s, ctx, future)
  end

  defp step(action, s, ctx) when action in [:refund, :chargeback],
    do:
      step(
        action,
        s,
        ctx,
        Enum.filter(s.model.grants, &(&1[:txn] && not Map.has_key?(s.adjusted, &1.txn)))
      )

  defp step(:reverse_and_restore, s, ctx) do
    case Enum.filter(
           Map.values(s.adjusted),
           &(&1.action == :chargeback and not Map.get(&1, :reversed, false))
         ) do
      [] -> s
      list -> reverse_and_restore(s, ctx, Enum.random(list))
    end
  end

  defp step(:minutes, s, _ctx) do
    Clock.set(DateTime.add(Clock.utc_now(), Enum.random([5, 20, 35]) * 60))
    s
  end

  defp step(:reserve, s, ctx) do
    q = quote!(ctx.account, Enum.random(["chat", "edit_model"]))
    now = Clock.utc_now()
    available = max(expected(s.model, now) - held(s, now), 0)

    case reserve(ctx.account, q) do
      {:ok, hold} ->
        assert q.micros <= available, "reserved #{q.micros} with #{available} available"

        h = %{
          reserved: hold.reserved_micros,
          consumed: 0,
          open: true,
          expires_at: hold.expires_at,
          born: hold.inserted_at
        }

        %{s | holds: Map.put(s.holds, hold.id, h)}

      {:error, {:spend_refused, %{reason: "available"}}} ->
        assert q.micros > available, "refused #{q.micros} with #{available} available"
        s
    end
  end

  defp step(:hold_step, s, ctx) do
    case Map.keys(s.holds) do
      [] -> s
      ids -> hold_step(s, ctx, Enum.random(ids))
    end
  end

  defp step(:hold_close, s, ctx) do
    now = Clock.utc_now()

    case for({id, h} <- s.holds, live?(h, now), do: id) do
      [] ->
        s

      ids ->
        id = Enum.random(ids)
        outcome = Enum.random(["completed", "failed", "cancelled"])
        {:ok, closed} = Spend.close(ctx.account, id, outcome)
        assert closed.status != "open"
        %{s | holds: Map.update!(s.holds, id, &%{&1 | open: false})}
    end
  end

  defp step(:cancel, %{model: %{cancel: nil}} = s, ctx) do
    now = Clock.utc_now()

    deliver(
      "subscription.canceled",
      sub(ctx.sub, ctx.customer,
        price: "pri_pro",
        status: "canceled",
        canceled_at: now,
        updated_at: now
      )
    )

    %{s | model: %{s.model | cancel: now}}
  end

  defp step(:cancel, s, _ctx), do: s

  defp step(_action, s, _ctx, []), do: s

  defp step(action, s, ctx, candidates) when action in [:refund, :chargeback] do
    g = Enum.random(candidates)
    id = "adj_#{ctx.n}_#{map_size(s.adjusted)}"
    adjust(ctx, id, g.txn, Atom.to_string(action), total(s, g.txn))
    took = left_in(g, Clock.utc_now(), s.model.cancel)
    grants = Enum.map(s.model.grants, &if(&1 == g, do: %{&1 | taken: &1.taken + took}, else: &1))

    entry = %{
      action: action,
      adj: id,
      txn: g.txn,
      took: took,
      start: g.start,
      finish: ends(g, s.model.cancel)
    }

    %{s | adjusted: Map.put(s.adjusted, g.txn, entry), model: %{s.model | grants: grants}}
  end

  defp total(s, txn), do: if(Map.get(s.txns, txn) == :pack, do: 1_000, else: 2_000)

  defp adjust(ctx, id, txn, action, amount),
    do:
      deliver(
        "adjustment.created",
        adjustment(id, txn,
          action: action,
          type: "full",
          amount: amount,
          customer: ctx.customer,
          at: Clock.utc_now()
        )
      )

  defp resend(s, ctx, candidates) do
    case candidates do
      [] ->
        s

      list ->
        {id, {:period, from, to}} = Enum.random(list)

        deliver(
          "transaction.completed",
          renewal_txn(ctx, id, {from, to}, DateTime.add(Clock.utc_now(), 7))
        )

        s
    end
  end

  defp reverse_and_restore(s, ctx, cb) do
    adjust(ctx, cb.adj <> "_r", cb.txn, "chargeback_reverse", total(s, cb.txn))
    settle()
    adj = Repo.get_by!(BillingAdjustment, external_id: cb.adj)

    {:ok, result} =
      Repo.transaction(fn -> Fulfillment.restore_chargeback(adj, ctx.account.id) end)

    restored = expected_restore(cb, s.model.cancel, Clock.utc_now())

    assert match?({:ok, _}, result) == not is_nil(restored),
           "restore #{inspect(cb)} got #{inspect(result)}"

    adjusted = Map.put(s.adjusted, cb.txn, Map.put(cb, :reversed, true))
    grants = if restored, do: s.model.grants ++ [restored], else: s.model.grants
    %{s | adjusted: adjusted, model: %{s.model | grants: grants}}
  end

  defp expected_restore(%{took: 0}, _cancel, _now), do: nil

  defp expected_restore(cb, cancel, now) do
    window = %{start: cb.start, finish: cb.finish}
    over? = cb.finish && not later?(ends(window, cancel) || cb.finish, now)
    after_cancel? = cb.finish && cancel && not later?(cancel, cb.start)
    start = if later?(cb.start, now), do: cb.start, else: now

    if after_cancel? || over?,
      do: nil,
      else: %{start: start, finish: cb.finish, amount: cb.took, taken: 0, used: 0}
  end

  defp live?(h, now), do: h.open and later?(h.expires_at, now)

  defp held(s, now, except \\ nil),
    do:
      s.holds
      |> Enum.filter(fn {id, h} -> id != except and live?(h, now) end)
      |> Enum.map(fn {_, h} -> h.reserved - h.consumed end)
      |> Enum.sum()

  defp hold_step(s, ctx, id) do
    h = s.holds[id]
    now = Clock.utc_now()
    left = h.reserved - h.consumed
    rights = expected(s.model, now) - held(s, now, id)
    room = min(left, rights)
    hold = Repo.get!(StabileoRepo.Schemas.AiCreditHold, id)

    meta = %{
      hold_id: id,
      step_key: "#{id}:#{System.unique_integer([:positive])}",
      operation: hd(StabileoBilling.Estimates.requests(hold.operation))
    }

    body = %{
      "model" => hold.model,
      "messages" => [%{"role" => "user", "content" => "paso"}],
      "max_completion_tokens" => 512
    }

    result = SandboxAi.step(ctx.account, meta, body)

    cond do
      not live?(h, now) ->
        assert {:error, :hold_closed} = result
        %{s | holds: Map.put(s.holds, id, %{h | open: false})}

      room >= micros(2) ->
        assert {:ok, r} = result, "step with #{room} of room: #{inspect(result)}"
        charged(s, id, r.charged_micros, room, now)

      room <= 0 ->
        assert {:error, reason} = result
        assert reason in [:insufficient_credits, :over_reservation]
        s

      true ->
        case result do
          {:ok, r} -> charged(s, id, r.charged_micros, room, now)
          {:error, _} -> s
        end
    end
  end

  defp charged(s, id, c, room, now) do
    assert c > 0 and c <= room, "charged #{c} with #{room} of room"
    h = s.holds[id]
    longest = DateTime.add(h.born, StabileoAi.Holds.max_life_s())
    wanted = Enum.min([DateTime.add(now, StabileoAi.Holds.ttl_s()), longest], DateTime)
    h = %{h | consumed: h.consumed + c, expires_at: Enum.max([h.expires_at, wanted], DateTime)}
    %{s | holds: Map.put(s.holds, id, h), model: spend(s.model, c, now)}
  end

  # The reference's own spending order: the grant that ends first, then the one added first.
  defp spend(model, c, now) do
    order =
      model.grants
      |> Enum.with_index()
      |> Enum.filter(fn {g, _} -> in_force?(g, now, model.cancel) end)
      |> Enum.sort_by(fn {g, i} ->
        {is_nil(ends(g, model.cancel)),
         ends(g, model.cancel) && DateTime.to_unix(ends(g, model.cancel), :microsecond), i}
      end)
      |> Enum.map(&elem(&1, 1))

    {grants, 0} =
      Enum.reduce(order, {model.grants, c}, fn i, {grants, rest} ->
        g = Enum.at(grants, i)
        take = min(rest, g.amount - g.taken - g.used)
        {List.replace_at(grants, i, %{g | used: g.used + take}), rest - take}
      end)

    %{model | grants: grants}
  end

  defp renewal_txn(ctx, id, period, updated_at),
    do:
      txn(
        id: id,
        customer: ctx.customer,
        sub: ctx.sub,
        origin: "subscription_recurring",
        items: [item("pri_pro", ctx.pro)],
        period: period,
        updated_at: updated_at
      )

  defp sum(query) do
    case Repo.one(query) do
      nil -> 0
      %Decimal{} = d -> Decimal.to_integer(d)
      n -> n
    end
  end

  defp conserved(account) do
    {:ok, _} = Ledger.expire_account(account.id, "test")
    balance = Ledger.balance(account.id, "test")

    assert sum(
             from(e in AiLedgerEntry,
               where: e.account_id == ^account.id and e.mode == "test",
               select: sum(e.amount_micros)
             )
           ) == balance

    lots =
      Repo.all(from(l in AiCreditLot, where: l.account_id == ^account.id and l.mode == "test"))

    open = lots |> Enum.map(& &1.remaining_micros) |> Enum.sum()
    assert open == max(balance, 0)

    for lot <- lots do
      assert sum(
               from(a in AiCreditAllocation,
                 where: a.lot_id == ^lot.id,
                 select: sum(a.amount_micros)
               )
             ) == lot.remaining_micros

      assert lot.remaining_micros >= 0 and lot.remaining_micros <= lot.granted_micros
    end

    waiting =
      sum(
        from(g in AiScheduledGrant,
          where: g.account_id == ^account.id and g.status == "scheduled",
          select: sum(g.amount_micros)
        )
      )

    assert waiting >= 0
    balance
  end

  test "at every step the balance is what the reference says and the ledger adds up", ctx do
    ops =
      ~w(advance advance advance renewal renewal pack resend resend_adjusted replay_all refund annul_future annul_future chargeback reverse_and_restore cancel reserve reserve reserve hold_step hold_step hold_step hold_step hold_step hold_step hold_step hold_close minutes minutes minutes)a

    for n <- 1..@timelines do
      Clock.set(DateTime.add(@t0, @day))
      account = Factory.insert(:account)
      customer = "ctm_tl_#{n}"
      sub_id = "sub_tl_#{n}"
      customer(account, customer)

      {:ok, :processed} =
        deliver(
          "subscription.created",
          sub(sub_id, customer, price: "pri_pro", period: period(0), updated_at: @t0)
        )

      c = %{n: n, account: account, customer: customer, sub: sub_id, pro: ctx.pro, pack: ctx.pack}

      first = "txn_#{n}_p0"
      deliver("transaction.completed", renewal_txn(c, first, period(0), Clock.utc_now()))
      {from, to} = period(0)

      model = %{
        grants: [%{start: from, finish: to, amount: micros(@plan), taken: 0, used: 0, txn: first}],
        cancel: nil
      }

      state = %{txns: %{first => {:period, from, to}}, adjusted: %{}, model: model, holds: %{}}

      Enum.reduce(1..@steps, state, fn i, s ->
        op = Enum.random(ops)
        s = step(op, s, c)
        settle()
        balance = conserved(account)
        held = held(s, Clock.utc_now())
        {:ok, summary} = Spend.summary(account)

        assert summary.held_micros == held,
               "timeline #{n}, step #{i} (#{op}): held #{summary.held_micros}, reference #{held}"

        assert summary.available_micros == max(balance - held, 0)
        conserved!(account)

        assert balance == expected(s.model, Clock.utc_now()),
               "timeline #{n}, step #{i} (#{op}) at #{Clock.utc_now()}: real #{balance}, reference #{expected(s.model, Clock.utc_now())}, #{inspect(s.model, pretty: true)} #{inspect(Repo.all(from(a in BillingAdjustment, select: {a.external_id, a.action, a.status, a.credits_reversed_micros, a.credits_unrecovered_micros})))} #{inspect(Repo.all(from(e in BillingEvent, where: e.status != "processed", select: {e.event_type, e.status, e.last_error})))}"

        s
      end)
    end
  end
end
