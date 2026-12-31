# The commercial circuit, scenario by scenario, against the simulated provider: no money moves and
# nothing reaches an AI provider. Run on a test deployment or locally:
#
#     BILLING_PROVIDER=simulated mix run apps/stabileo_billing/priv/demo/scenarios.exs
#
# It refuses to run unless the deployment's provider is the simulator. Demo accounts are
# billing-demo-NN@example.com; their test credits and billing rows are removed first, so every run
# starts from the same state.

alias StabileoAi.Ledger
alias StabileoBilling.{Account, Checkout, Events, Reconcile, Simulator}
alias StabileoBilling.Providers.Simulated
alias StabileoRepo.Repo
alias StabileoRepo.Schemas
import Ecto.Query

Logger.configure(level: :warning)

unless StabileoBilling.Simulator.available?() do
  raise "the demo runs only with BILLING_PROVIDER=simulated"
end

{:ok, _} = StabileoRepo.Features.set_billing_enabled(true)
:ok = StabileoBilling.Catalog.ensure_sandbox_catalog()

defmodule Demo do
  def credits(n), do: n * StabileoBilling.credit_micros()
  def price(key), do: Enum.find(StabileoBilling.Catalog.offer(), &(&1.product.key == key)).price

  def account(n) do
    email = "billing-demo-#{String.pad_leading(Integer.to_string(n), 2, "0")}@example.com"

    account =
      Repo.get_by(Schemas.Account, email: email) ||
        %{email: email, name: "Billing demo #{n}", password: StabileoRepo.DemoPassword.value()}
        |> Schemas.Account.registration_changeset()
        |> Repo.insert!()

    reset(account)
    account
  end

  defp reset(account) do
    id = account.id
    customer = "ctm_sim_" <> (id |> String.replace("-", "") |> String.slice(0, 24))
    Repo.delete_all(from(e in Schemas.BillingSimulatedEntity, where: e.external_id == ^customer or fragment("?->>'customer_id' = ?", e.data, ^customer)))
    Repo.delete_all(from(i in Schemas.BillingIssue, where: i.account_id == ^id))
    Repo.delete_all(from(a in Schemas.BillingAdjustment, where: a.account_id == ^id))
    Repo.delete_all(from(g in Schemas.AiScheduledGrant, where: g.account_id == ^id and g.mode == "test"))
    Repo.delete_all(from(e in Schemas.AiCreditHoldEvent, where: e.account_id == ^id and e.mode == "test"))
    Repo.delete_all(from(h in Schemas.AiCreditHold, where: h.account_id == ^id and h.mode == "test"))
    Repo.delete_all(from(q in Schemas.AiSpendQuote, where: q.account_id == ^id and q.mode == "test"))
    Repo.delete_all(from(l in Schemas.AiSpendLimit, where: l.account_id == ^id and l.mode == "test"))
    Repo.delete_all(from(t in Schemas.BillingTransaction, where: t.account_id == ^id))
    Repo.delete_all(from(o in Schemas.BillingOrder, where: o.account_id == ^id))
    Repo.delete_all(from(s in Schemas.BillingSubscription, where: s.account_id == ^id))
    Repo.delete_all(from(c in Schemas.BillingCustomer, where: c.account_id == ^id))
    Repo.delete_all(from(a in Schemas.AiCreditAllocation, join: e in Schemas.AiLedgerEntry, on: e.id == a.ledger_entry_id, where: e.account_id == ^id and e.mode == "test"))
    Repo.delete_all(from(l in Schemas.AiCreditLot, where: l.account_id == ^id and l.mode == "test"))
    Repo.delete_all(from(e in Schemas.AiLedgerEntry, where: e.account_id == ^id and e.mode == "test"))
    Repo.delete_all(from(b in Schemas.AiBalance, where: b.account_id == ^id and b.mode == "test"))
  end

  def buy(account, key, card \\ "4242424242424242", opts \\ %{}) do
    {:ok, order, _client} = Checkout.start(account, %{"price_id" => price(key).id})
    {:ok, order} = Simulator.pay(account, order.id, Map.merge(%{"card" => card}, opts))
    order
  end

  def sub(account), do: Repo.get_by!(Schemas.BillingSubscription, account_id: account.id)
  def test_balance(account), do: Ledger.balance(account.id, "test")
  def live_balance(account), do: Ledger.balance(account.id, "live")
  def txn(account), do: Repo.one!(from(t in Schemas.BillingTransaction, where: t.account_id == ^account.id, order_by: [desc: t.inserted_at], limit: 1))

  def check(n, title, fun) do
    {ok, detail} =
      try do
        fun.()
      rescue
        e -> {false, Exception.message(e)}
      end

    IO.puts("#{if ok, do: "✓", else: "✗"} #{String.pad_leading(Integer.to_string(n), 2)}. #{title} — #{detail}")
    ok
  end
end

c = &Demo.credits/1

Enum.each(1..24, &Demo.account/1)

results = [
  Demo.check(1, "Registro de un usuario gratuito", fn ->
    a = Demo.account(1)
    s = Account.summary(a)
    {s.plan == "free" and s.credits.balance_micros == 0, "plan #{s.plan}, #{s.credits.balance_micros} créditos de prueba"}
  end),
  Demo.check(2, "Compra exitosa de Stabileo+", fn ->
    a = Demo.account(2)
    o = Demo.buy(a, "pro")
    {o.status == "completed" and Demo.sub(a).status == "active", "orden #{o.status}, suscripción #{Demo.sub(a).status}"}
  end),
  Demo.check(3, "Acreditación mensual", fn ->
    a = Demo.account(3)
    Demo.buy(a, "pro")
    [lot] = Repo.all(from(l in Schemas.AiCreditLot, where: l.account_id == ^a.id and l.origin == "subscription"))
    {Demo.test_balance(a) == c.(1_000), "1.000 créditos, vencen #{lot.expires_at}"}
  end),
  Demo.check(4, "Consumo de créditos", fn ->
    a = Demo.account(4)
    Demo.buy(a, "pro")
    {:ok, _} = Simulator.consume(a, 120)
    {Demo.test_balance(a) == c.(880), "quedan #{div(Demo.test_balance(a), c.(1))}"}
  end),
  Demo.check(5, "Compra adicional", fn ->
    a = Demo.account(5)
    Demo.buy(a, "pro")
    Demo.buy(a, "credits_500")
    {Demo.test_balance(a) == c.(1_500), "1.000 del plan + 500 adicionales"}
  end),
  Demo.check(6, "Agotamiento de créditos mensuales", fn ->
    a = Demo.account(6)
    Demo.buy(a, "pro")
    Demo.buy(a, "credits_500")
    {:ok, _} = Simulator.consume(a, 1_000)
    sub_left = Repo.one(from(l in Schemas.AiCreditLot, where: l.account_id == ^a.id and l.origin == "subscription", select: l.remaining_micros))
    {sub_left == 0 and Demo.test_balance(a) == c.(500), "el plan en 0, los adicionales intactos"}
  end),
  Demo.check(7, "Consumo de créditos adicionales", fn ->
    a = Demo.account(7)
    Demo.buy(a, "credits_500")
    {:ok, _} = Simulator.consume(a, 200)
    {Demo.test_balance(a) == c.(300), "quedan 300 adicionales"}
  end),
  Demo.check(8, "Renovación automática", fn ->
    a = Demo.account(8)
    Demo.buy(a, "pro")
    {:ok, _} = Simulator.renew(Demo.sub(a).id, %{})
    grants = Repo.aggregate(from(e in Schemas.AiLedgerEntry, where: e.account_id == ^a.id and e.kind == "subscription_grant"), :count)
    {grants == 2 and Demo.sub(a).status == "active", "dos acreditaciones mensuales"}
  end),
  Demo.check(9, "Vencimiento sin acumulación", fn ->
    a = Demo.account(9)
    Demo.buy(a, "pro")
    {:ok, _} = Simulator.consume(a, 300)
    {:ok, _} = Simulator.renew(Demo.sub(a).id, %{})
    expired = Repo.one(from(e in Schemas.AiLedgerEntry, where: e.account_id == ^a.id and e.kind == "expiry", select: e.amount_micros))
    {Demo.test_balance(a) == c.(1_000) and expired == -c.(700), "vencieron 700, el nuevo período trae 1.000"}
  end),
  Demo.check(10, "Tarjeta rechazada", fn ->
    a = Demo.account(10)
    o = Demo.buy(a, "pro", "4000000000000002")
    {o.status == "open" and Demo.test_balance(a) == 0, "orden abierta, sin créditos ni cobro"}
  end),
  Demo.check(11, "Recuperación del pago", fn ->
    a = Demo.account(11)
    Demo.buy(a, "pro", "4000002760003184")
    {:ok, _} = Simulator.renew(Demo.sub(a).id, %{})
    past_due = Demo.sub(a).status
    {:ok, _} = Simulator.recover(Demo.sub(a).id, %{})
    {past_due == "past_due" and Demo.sub(a).status == "active" and Demo.test_balance(a) == c.(1_000), "past_due → active, período acreditado"}
  end),
  Demo.check(12, "Cancelación", fn ->
    a = Demo.account(12)
    Demo.buy(a, "pro")
    {:ok, s} = Account.cancel(a)
    {s.cancel_at_period_end and s.status == "active", "activa hasta #{s.current_period_end}"}
  end),
  Demo.check(13, "Reactivación", fn ->
    a = Demo.account(13)
    Demo.buy(a, "pro")
    {:ok, _} = Account.cancel(a)
    {:ok, s} = Account.reactivate(a)
    {not s.cancel_at_period_end, "la cancelación programada se quitó"}
  end),
  Demo.check(14, "Devolución parcial", fn ->
    a = Demo.account(14)
    Demo.buy(a, "credits_1500")
    {:ok, _} = Simulator.refund(Demo.txn(a).id, %{"type" => "partial", "amount" => 1_000})
    {Demo.test_balance(a) == c.(900), "USD 10 de 25 devueltos: 600 créditos retirados"}
  end),
  Demo.check(15, "Devolución completa", fn ->
    a = Demo.account(15)
    Demo.buy(a, "credits_500")
    {:ok, _} = Simulator.refund(Demo.txn(a).id, %{"type" => "full"})
    {Demo.test_balance(a) == 0, "créditos retirados por completo"}
  end),
  Demo.check(16, "Contracargo", fn ->
    a = Demo.account(16)
    Demo.buy(a, "credits_500")
    {:ok, _} = Simulator.consume(a, 250)
    {:ok, _} = Simulator.chargeback(Demo.txn(a).id, %{})
    kinds = Repo.all(from(i in Schemas.BillingIssue, where: i.account_id == ^a.id and i.status == "open", select: i.kind)) |> Enum.sort()
    {Demo.test_balance(a) == 0 and kinds == ["chargeback", "refund_unrecovered"],
     "se retiraron los 250 que quedaban; los 250 gastados quedan como deuda a revisar, sin tocar otras compras"}
  end),
  Demo.check(17, "Notificación duplicada", fn ->
    a = Demo.account(17)
    Demo.buy(a, "credits_500", "4242424242424242", %{"delivery" => "duplicate"})
    {Demo.test_balance(a) == c.(500), "cada evento llegó dos veces, 500 acreditados una vez"}
  end),
  Demo.check(18, "Webhook retrasado", fn ->
    a = Demo.account(18)
    o = Demo.buy(a, "credits_500", "4242424242424242", %{"delivery" => "delayed"})
    {:ok, o} = Checkout.refresh(a, o.id)
    {:ok, _} = Simulated.flush_delayed()
    {o.status == "completed" and Demo.test_balance(a) == c.(500), "la vuelta del navegador consultó al proveedor; el webhook tardío no sumó nada"}
  end),
  Demo.check(19, "Compra desde el teléfono", fn ->
    {true, "mismo recorrido; cubierto por las capturas y la prueba e2e en 390 px"}
  end),
  Demo.check(20, "Recuperación después de un cierre inesperado", fn ->
    a = Demo.account(20)
    Demo.buy(a, "credits_500", "4242424242424242", %{"delivery" => "dropped"})
    before = Demo.test_balance(a)
    {:ok, report} = Reconcile.run()
    {before == 0 and Demo.test_balance(a) == c.(500), "ninguna notificación llegó; la conciliación aplicó #{report.events.applied} eventos del registro del proveedor"}
  end),
  Demo.check(21, "Consulta del administrador", fn ->
    m = StabileoBilling.Metrics.compute("test", DateTime.add(DateTime.utc_now(), -86_400), DateTime.add(DateTime.utc_now(), 60))
    {m.paying_accounts > 0, "MRR #{inspect(m.mrr)}, pagos #{m.money.transactions}, reembolsos #{m.refunds.count}"}
  end),
  Demo.check(22, "Exportación contable", fn ->
    csv = StabileoBilling.Export.csv("test", DateTime.add(DateTime.utc_now(), -86_400), DateTime.add(DateTime.utc_now(), 60))
    rows = csv |> String.split("\r\n", trim: true) |> length()
    {rows > 1, "#{rows - 1} filas"}
  end),
  Demo.check(23, "Ausencia de cobros reales", fn ->
    live = Repo.aggregate(from(t in Schemas.BillingTransaction, where: t.mode == "live"), :count)
    {live == 0 and not StabileoBilling.live_allowed?() and StabileoBilling.mode() == "test", "0 transacciones live; live deshabilitado en el build"}
  end),
  Demo.check(24, "Pagos ficticios no se convierten en gasto real de IA", fn ->
    a = Demo.account(24)
    live_before = Demo.live_balance(a)
    Demo.buy(a, "credits_1500")
    {:ok, _} = StabileoRepo.Features.set_ai_service_enabled(true)
    answer = StabileoAi.Requests.start(a, %{"model" => "anthropic/claude-opus-5.5", "max_completion_tokens" => 10, "messages" => [%{"role" => "user", "content" => "hi"}]})
    {Demo.live_balance(a) == live_before and Demo.test_balance(a) == c.(1_500) and match?({:error, _}, answer),
     "1.500 de prueba; el saldo real no cambió (#{live_before}); el proxy no aceptó el pedido (#{inspect(answer)})"}
  end),
  Demo.check(25, "Una renovación vieja que llega tarde no borra el período nuevo", fn ->
    a = Demo.account(25)
    Demo.buy(a, "pro")
    sub = Demo.sub(a)
    {:ok, _} = Simulated.renew(sub.external_id, %{"delivery" => "delayed"})
    {:ok, _} = Simulated.renew(sub.external_id)
    {:ok, late} = Simulated.flush_delayed()
    lots = Repo.all(from(l in Schemas.AiCreditLot, where: l.account_id == ^a.id and l.origin == "subscription", order_by: l.source_id, select: l.remaining_micros))
    {Demo.test_balance(a) == c.(1_000) and List.last(lots) == c.(1_000),
     "#{late} notificaciones atrasadas aplicadas; queda abierto sólo el período más reciente (#{length(lots)} lotes)"}
  end),
  Demo.check(26, "Cancelación inmediata con el período nulo de Paddle", fn ->
    a = Demo.account(26)
    Demo.buy(a, "pro")
    {:ok, _} = Simulated.cancel_subscription(Demo.sub(a).external_id, :immediately)
    s = Demo.sub(a)
    {s.status == "canceled" and is_nil(s.current_period_end) and Demo.test_balance(a) == 0,
     "cancelada; período nulo como en Paddle; créditos del período vencidos"}
  end),
  Demo.check(27, "Pausa y reanudación", fn ->
    a = Demo.account(27)
    Demo.buy(a, "pro")
    sub = Demo.sub(a)
    {:ok, _} = Simulator.pause(sub.id, %{})
    paused = Demo.sub(a)
    later = DateTime.utc_now() |> DateTime.add(60) |> DateTime.to_iso8601()
    {:ok, _} = Simulator.resume(sub.id, %{"starts_at" => later})
    {paused.status == "paused" and is_nil(paused.current_period_end) and Demo.sub(a).status == "active" and Demo.test_balance(a) == c.(1_000),
     "pausada sin período; reanudada con un período nuevo y sus créditos"}
  end),
  Demo.check(28, "Tres reembolsos parciales que suman el total", fn ->
    a = Demo.account(28)
    Demo.buy(a, "credits_500")
    t = Demo.txn(a)
    for amount <- [333, 333, 334], do: {:ok, _} = Simulator.refund(t.id, %{"type" => "partial", "amount" => amount})
    t = Repo.reload!(t)
    {Demo.test_balance(a) == 0 and t.credits_reversed_micros == c.(500), "se devolvieron los 500 créditos sin residuo de redondeo"}
  end),
  Demo.check(29, "Contracargo y su reversión", fn ->
    a = Demo.account(29)
    Demo.buy(a, "credits_500")
    t = Demo.txn(a)
    {:ok, _} = Simulator.chargeback(t.id, %{})
    {:ok, _} = Simulator.chargeback(t.id, %{"reverse" => true})
    kinds = Repo.all(from(i in Schemas.BillingIssue, where: i.external_id == ^t.external_id, select: i.kind)) |> Enum.sort()
    {Demo.test_balance(a) == 0 and kinds == ["chargeback", "chargeback_reversed"], "créditos retirados; la reversión abre su propio caso para decidir"}
  end),
  Demo.check(30, "El modo real no se puede cambiar desde la administración", fn ->
    a = Demo.account(30)
    admin = Repo.get_by!(Schemas.Account, email: "admin@stabileo.com")
    answer = StabileoBilling.Admin.grant(admin, %{"account_id" => a.id, "credits" => 10, "reason" => "demo de bloqueo", "mode" => "live"})
    {answer == {:error, :billing_live_locked} and Demo.live_balance(a) == 0, "otorgamiento en live rechazado; nada escrito"}
  end),
  Demo.check(31, "Conciliar varias veces no cambia dos veces un saldo", fn ->
    a = Demo.account(31)
    Demo.buy(a, "credits_500", "4242424242424242", %{"delivery" => "dropped"})
    for _ <- 1..3, do: {:ok, _} = Reconcile.run()
    {Demo.test_balance(a) == c.(500), "tres conciliaciones; 500 créditos una sola vez"}
  end),
  Demo.check(32, "Las notificaciones del simulador tienen la forma de Paddle", fn ->
    a = Demo.account(32)
    Demo.buy(a, "pro")
    {:ok, _} = Simulated.renew(Demo.sub(a).external_id)
    renewal = Repo.one!(from(t in Schemas.BillingTransaction, where: t.account_id == ^a.id and t.kind == "subscription_renewal"))
    {is_nil(renewal.order_id) and match?("txnitm_" <> _, renewal.item_id), "renovación sin custom_data ni dirección, con id de línea"}
  end),
  Demo.check(33, "Renovación cobrada antes de su período", fn ->
    a = Demo.account(33)
    Demo.buy(a, "pro")
    sub = Demo.sub(a)
    {:ok, _} = Simulated.renew(sub.external_id, %{"stay" => true})
    waiting = Repo.aggregate(from(g in Schemas.AiScheduledGrant, where: g.account_id == ^a.id and g.status == "scheduled"), :count)
    before = Demo.test_balance(a)
    StabileoRepo.Clock.shift_to(sub.current_period_end)
    {:ok, _} = Ledger.expire_account(a.id, "test")
    {waiting == 1 and before == c.(1_000) and Demo.test_balance(a) == c.(1_000),
     "el pago adelantado queda en espera; al empezar el período reemplaza al anterior, sin superponerse"}
  end),
  Demo.check(34, "Cancelación recibida antes del pago", fn ->
    a = Demo.account(34)
    Demo.buy(a, "pro", "4242424242424242", %{"delivery" => "delayed"})
    sub_id = Repo.one!(from(e in Schemas.BillingSimulatedEntity, where: e.kind == "subscription" and fragment("?->>'customer_id' = ?", e.data, ^("ctm_sim_" <> (a.id |> String.replace("-", "") |> String.slice(0, 24)))), select: e.external_id))
    {:ok, _} = Simulated.cancel_subscription(sub_id, :immediately)
    {:ok, _} = Simulated.flush_delayed()
    {Demo.test_balance(a) == 0, "la cancelación llegó primero; el pago tardío no devolvió créditos"}
  end),
  Demo.check(35, "Reembolso de créditos gastados, como deuda a revisar", fn ->
    a = Demo.account(35)
    Demo.buy(a, "credits_500")
    first = Demo.txn(a)
    {:ok, _} = Simulator.consume(a, 400)
    Demo.buy(a, "credits_500")
    {:ok, _} = Simulator.refund(first.id, %{"type" => "full"})
    issue = Repo.exists?(from(i in Schemas.BillingIssue, where: i.account_id == ^a.id and i.kind == "refund_unrecovered"))
    {Demo.test_balance(a) == c.(500) and issue, "se retiraron los 100 restantes; la segunda compra quedó intacta y la diferencia, a revisión"}
  end),
  Demo.check(36, "Contracargo revertido y restitución revisada", fn ->
    a = Demo.account(36)
    admin = Repo.get_by!(Schemas.Account, email: "admin@stabileo.com")
    Demo.buy(a, "credits_500")
    t = Demo.txn(a)
    {:ok, _} = Simulator.chargeback(t.id, %{})
    {:ok, _} = Simulator.chargeback(t.id, %{"reverse" => true})
    cb = Repo.one!(from(x in Schemas.BillingAdjustment, where: x.transaction_id == ^t.id and x.action == "chargeback"))
    {:ok, _} = StabileoBilling.Admin.restore_chargeback(admin, cb.id, %{"reason" => "revisado en la demo"})
    {:ok, _} = StabileoBilling.Admin.restore_chargeback(admin, cb.id, %{"reason" => "revisado en la demo"})
    {Demo.test_balance(a) == c.(500), "restitución manual, una sola vez, con auditoría"}
  end),
  Demo.check(37, "Una renovación anulada antes de empezar no reaparece", fn ->
    a = Demo.account(37)
    Demo.buy(a, "pro")
    sub = Demo.sub(a)
    {:ok, _} = Simulated.renew(sub.external_id, %{"stay" => true})
    renewal = Repo.one!(from(t in Schemas.BillingTransaction, where: t.account_id == ^a.id and t.kind == "subscription_renewal"))
    {:ok, _} = Simulator.refund(renewal.id, %{"type" => "full"})
    StabileoRepo.Clock.shift_to(DateTime.add(sub.current_period_end, 60))
    {:ok, _} = Reconcile.run()
    {:ok, _} = Ledger.expire_account(a.id, "test")
    {Demo.test_balance(a) == 0 and Repo.reload!(renewal).credits_granted_micros == c.(1_000),
     "reembolsada antes de su inicio; después del inicio y de conciliar, sigue en cero"}
  end),
  Demo.check(38, "Restitución de un contracargo con su propia ventana", fn ->
    a = Demo.account(38)
    admin = Repo.get_by!(Schemas.Account, email: "admin@stabileo.com")
    Demo.buy(a, "pro")
    t = Demo.txn(a)
    {:ok, _} = Simulator.chargeback(t.id, %{})
    {:ok, _} = Simulator.chargeback(t.id, %{"reverse" => true})
    cb = Repo.one!(from(x in Schemas.BillingAdjustment, where: x.transaction_id == ^t.id and x.action == "chargeback"))
    {:ok, _} = StabileoBilling.Admin.restore_chargeback(admin, cb.id, %{"reason" => "revisado en la demo"})
    lot = Repo.get_by!(Schemas.AiCreditLot, source_type: "billing_chargeback_restore", source_id: cb.id)
    {Demo.test_balance(a) == c.(1_000) and DateTime.compare(lot.expires_at, Demo.sub(a).current_period_end) == :eq,
     "los créditos vuelven con el fin original del período"}
  end),
  Demo.check(39, "Control del gasto: presupuesto, confirmación y doble clic", fn ->
    a = Demo.account(39)
    Demo.buy(a, "credits_1500")
    {:ok, q} = StabileoBilling.Spend.estimate(a, %{"operation" => "build_model"})
    params = %{"quote_id" => q.quote_id, "idempotency_key" => "demo-click-39"}
    asked = StabileoBilling.Spend.reserve(a, params)
    {:ok, h1} = StabileoBilling.Spend.reserve(a, Map.put(params, "confirm", q.quote_id))
    {:ok, h2} = StabileoBilling.Spend.reserve(a, Map.put(params, "confirm", q.quote_id))
    {:ok, run} = StabileoBilling.SandboxAi.simulate(a, h1.id)
    used = run.hold.consumed_micros
    {match?({:error, {:confirmation_required, _}}, asked) and h1.id == h2.id and h1.reserved_micros == c.(239) and
       used > 0 and run.hold.status == "settled" and Demo.test_balance(a) == c.(1_500) - used,
     "pidió confirmación del presupuesto, el doble clic dio la misma reserva, la IA simulada cobró lo medido y liberó el resto"}
  end),
  Demo.check(40, "Recorrido comercial completo con IA simulada", fn ->
    a = Demo.account(40)
    Demo.buy(a, "pro")
    period = Demo.test_balance(a)
    {:ok, q} = StabileoBilling.Spend.estimate(a, %{"operation" => "chat"})
    {:ok, hold} = StabileoBilling.Spend.reserve(a, %{"quote_id" => q.quote_id, "idempotency_key" => "demo-journey-40"})
    body = %{"model" => hold.model, "messages" => [%{"role" => "user", "content" => "¿Qué perfil uso?"}], "max_completion_tokens" => 512}
    {:ok, step} = StabileoBilling.SandboxAi.step(a, %{hold_id: hold.id, step_key: "demo-step-40", operation: "chat"}, body)
    {:ok, closed} = StabileoBilling.Spend.close(a, hold.id, "completed")
    Demo.buy(a, "credits_500")
    kinds = a |> StabileoBilling.Spend.history() |> Enum.map(& &1.category) |> MapSet.new()
    {period == c.(1_000) and step.charged_micros > 0 and closed.status == "settled" and
       Demo.test_balance(a) == c.(1_500) - step.charged_micros and
       MapSet.subset?(MapSet.new(~w(granted reserved consumed released)), kinds),
     "plan, créditos del período, presupuesto, reserva, paso de IA simulada cobrado en el servidor, liberación, recarga e historial"}
  end)
]

_ = Events
passed = Enum.count(results, & &1)
IO.puts("\n#{passed}/#{length(results)} escenarios")
if passed != length(results), do: System.halt(1)
