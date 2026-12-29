# What plans and packs earn once AI costs are paid: a labeled simulation.
#
#     elixir apps/stabileo_billing/priv/demo/economics.exs > economics.md
#
# It reads no database and calls no provider. Every figure is either measured from the code (the
# charge formula, the credit unit, the refund rules) or comes from an assumption printed in the
# report, with a fixed seed, so two runs print the same report. Real usage figures come from the
# admin's "Costos de IA" tab (StabileoAi.CostReport) once real requests exist.

defmodule Economics do
  @seed {2026, 12, 18}
  @credit_micros 10_000
  @markup 50
  @fee_percent 5
  @fee_fixed_cents 50

  @models [
    {"económico", 0.30, 1.20},
    {"intermedio", 3.0, 15.0},
    {"frontera", 15.0, 75.0}
  ]

  @operations [
    {"Consulta en el chat", {1, 1}, 6_000, 600},
    {"Conversación (5–15 consultas con contexto que crece)", {5, 15}, 6_000, 600},
    {"Generación de un modelo estructural", {4, 12}, 12_000, 2_500},
    {"Lectura de un plano", {1, 3}, 20_000, 1_500},
    {"Lectura de un plano grande (8–20 hojas)", {8, 20}, 25_000, 1_800},
    {"Revisión de ingeniería", {2, 5}, 25_000, 2_000},
    {"Corrección de un modelo", {1, 3}, 10_000, 1_000}
  ]

  @retry_rate 0.08
  @error_rate 0.03
  @missing_rate 0.01
  @samples 4_000
  @subscribers 2_000

  @plan {"Stabileo+ mensual", 2_000, 1_000}
  @packs [{"500 créditos", 1_000, 500}, {"1500 créditos", 2_500, 1_500}]

  @groups [
    {"bajo", 0.40, {0.0, 0.2}, 0},
    {"medio", 0.40, {0.2, 0.7}, 0},
    {"alto", 0.15, {0.7, 1.0}, 0},
    {"intensivo", 0.05, {1.0, 1.0}, 3}
  ]

  def run do
    :rand.seed(:exsss, @seed)
    header()
    measured()
    assumptions()
    for model <- @models, do: operations(model)
    reach()
    subscriptions()
    packs()
    refunds()
    missing()
  end

  defp header do
    IO.puts("""
    # Economía de los créditos de IA: simulación etiquetada

    > Este informe separa lo **medido** (lo que dice el código y prueban los tests) de lo **supuesto** (precios de modelos, tamaño de las consultas, comportamiento de los usuarios). No hay datos reales de uso: el informe de costos real (`StabileoAi.CostReport`) existe y muestra p50, p90, p95 y p99 por operación, pero no se consultó ninguna base con pedidos reales ni se llamó a ninguna API paga. La base local tiene 8 pedidos sintéticos de pruebas, que no sirven como muestra. Los precios de Stabileo son los valores de prueba del catálogo Sandbox.
    """)
  end

  defp measured do
    IO.puts("""
    ## Medido en el código

    | Dato | Valor | Dónde |
    |---|---|---|
    | Un crédito | 1 centavo de saldo, #{@credit_micros} micro-dólares | `StabileoAi.Pricing.token_micros/0`, `StabileoBilling.credit_micros/0` |
    | Recargo sobre el costo del proveedor | #{@markup} % por defecto, configurable de 0 a 500 | `ai_markup_percent` |
    | Cobro de una consulta | costo × 1,#{@markup} redondeado hacia arriba al micro-dólar | `Pricing.charge/2` |
    | Consulta que falla con costo informado | se cobra lo informado | `Requests.finish/4` |
    | Consulta sin costo informado (`missing`) | no se cobra; Stabileo paga igual | política vigente, sin cambios |
    | Créditos del plan | vencen al fin del período; no se acumulan | `credit_expiry: period_end` |
    | Recargas | no vencen con el período | `refunds_test.exs`, `temporal_order_test.exs` |
    | Reembolso en Sandbox | sólo de la compra reembolsada (`lot_only`); lo gastado queda como caso a revisar | `refunds_test.exs` |
    | Residuo de redondeo en reembolsos parciales | 0 | `refunds_test.exs` |
    """)
  end

  defp assumptions do
    IO.puts("""
    ## Supuestos

    | Supuesto | Valor |
    |---|---|
    | Modelos (precios hipotéticos por millón de tokens, entrada / salida) | #{Enum.map_join(@models, "; ", fn {n, i, o} -> "#{n}: US$ #{i} / US$ #{o}" end)} |
    | Comisión de cobro | #{@fee_percent} % + US$ #{@fee_fixed_cents / 100} (tarifa pública de Paddle, a confirmar en el contrato) |
    | Reintentos | #{round(@retry_rate * 100)} % de las llamadas se repite una vez; el intento fallido consume la mitad |
    | Errores del proveedor | #{round(@error_rate * 100)} % de las llamadas falla después de consumir la mitad, con costo informado |
    | Costos no informados | #{round(@missing_rate * 100)} % de las llamadas |
    | Tamaño de cada llamada | log-normal alrededor de la mediana de la tabla, desvío 0,6; el contexto crece 15 % por llamada dentro de una operación |
    | Suscriptores | 40 % uso bajo (0–20 % de los créditos), 40 % medio (20–70 %), 15 % alto (70–100 %), 5 % intensivo (todo, más hasta 3 recargas de 500) |
    | Muestras por operación | #{@samples} |
    | Semilla | #{inspect(@seed)} |
    """)
  end

  defp lognormal(median), do: max(1, round(median * :math.exp(0.6 * :rand.normal())))
  defp call_cost({_n, pin, pout}, input, output), do: round(input * pin + output * pout)
  defp charge(cost), do: div(cost * (100 + @markup) + 99, 100)

  defp call(model, input, output) do
    full = call_cost(model, lognormal(input), lognormal(output))

    cond do
      :rand.uniform() < @error_rate -> {div(full, 2), charge(div(full, 2))}
      :rand.uniform() < @missing_rate -> {full, 0}
      :rand.uniform() < @retry_rate -> {full + div(full, 2), charge(full) + charge(div(full, 2))}
      true -> {full, charge(full)}
    end
  end

  defp sample(model, {_label, {lo, hi}, input, output}) do
    calls = lo + :rand.uniform(hi - lo + 1) - 1

    Enum.reduce(1..calls, {0, 0}, fn n, {cost, charged} ->
      {c, ch} = call(model, round(input * (1 + 0.15 * (n - 1))), output)
      {cost + c, charged + ch}
    end)
  end

  defp pct(sorted, p), do: Enum.at(sorted, max(0, ceil(p * length(sorted)) - 1))
  defp usd(micros), do: :erlang.float_to_binary(micros / 1_000_000, decimals: 4)
  defp credits(micros), do: :erlang.float_to_binary(micros / @credit_micros, decimals: 1)
  defp money(cents), do: "US$ " <> :erlang.float_to_binary(cents / 100, decimals: 2)

  defp operations({name, _, _} = model) do
    IO.puts(
      """
      ## Costo por operación, modelo #{name}

      Costo para Stabileo y créditos descontados por operación completa, con reintentos y errores. Percentiles por operación.

      | Operación | Costo p50 | p90 | p95 | p99 (US$) | Créditos p50 | p90 | p95 | p99 |
      |---|---|---|---|---|---|---|---|---|
      """
      |> String.trim_trailing()
    )

    rows =
      for op = {label, _, _, _} <- @operations do
        runs = for _ <- 1..@samples, do: sample(model, op)
        costs = runs |> Enum.map(&elem(&1, 0)) |> Enum.sort()
        charged = runs |> Enum.map(&elem(&1, 1)) |> Enum.sort()

        IO.puts(
          "| #{label} | #{usd(pct(costs, 0.5))} | #{usd(pct(costs, 0.9))} | #{usd(pct(costs, 0.95))} | #{usd(pct(costs, 0.99))} | " <>
            "#{credits(pct(charged, 0.5))} | #{credits(pct(charged, 0.9))} | #{credits(pct(charged, 0.95))} | #{credits(pct(charged, 0.99))} |"
        )

        {label, pct(charged, 0.5), pct(charged, 0.95)}
      end

    Process.put({:reach, name}, rows)
    IO.puts("")
  end

  defp reach do
    {_n, _c, plan_credits} = @plan
    budget = plan_credits * @credit_micros

    IO.puts(
      """
      ## Qué alcanza con los #{plan_credits} créditos del plan Stabileo+

      Veces por mes con la operación típica (p50) y con una cara (p95), por modelo.

      | Operación | #{Enum.map_join(@models, " | ", fn {n, _, _} -> "#{n} p50 · p95" end)} |
      |---|#{Enum.map_join(@models, "", fn _ -> "---|" end)}
      """
      |> String.trim_trailing()
    )

    for {label, _, _, _} <- @operations do
      cells =
        Enum.map_join(@models, " | ", fn {n, _, _} ->
          {_, p50, p95} = Enum.find(Process.get({:reach, n}), &(elem(&1, 0) == label))
          "#{div(budget, max(p50, 1))} · #{div(budget, max(p95, 1))}"
        end)

      IO.puts("| #{label} | #{cells} |")
    end

    IO.puts("")
  end

  defp fee(cents), do: div(cents * @fee_percent, 100) + @fee_fixed_cents

  defp group do
    r = :rand.uniform()

    Enum.reduce_while(@groups, 0.0, fn {name, share, range, packs}, acc ->
      if r <= acc + share, do: {:halt, {name, range, packs}}, else: {:cont, acc + share}
    end)
    |> case do
      {_, _, _} = g -> g
      _ -> List.last(@groups) |> then(fn {n, _, r, p} -> {n, r, p} end)
    end
  end

  defp subscriptions do
    {name, cents, plan_credits} = @plan
    net = cents - fee(cents)
    {_, pack_cents, pack_credits} = hd(@packs)
    pack_net = pack_cents - fee(pack_cents)
    cost_per_credit = 1.0 / (1 + @markup / 100)

    IO.puts(
      """
      ## Margen por suscriptor, por mes

      Ingreso neto de comisión menos el costo de los créditos usados (cada crédito usado le cuesta a Stabileo 1 centavo ÷ 1,#{@markup}). Los créditos del plan que no se usan vencen. Un suscriptor intensivo usa todo y compra hasta 3 recargas de #{pack_credits} que también usa. Esta tabla no depende del modelo: el recargo fija la relación entre crédito y costo.

      | Grupo | Parte | Créditos usados (p50) | Margen p5 | p50 | p95 |
      |---|---|---|---|---|---|
      """
      |> String.trim_trailing()
    )

    all =
      for _ <- 1..@subscribers do
        {g, {lo, hi}, max_packs} = group()
        packs = if max_packs > 0, do: :rand.uniform(max_packs), else: 0
        used = round(plan_credits * (lo + :rand.uniform() * (hi - lo))) + packs * pack_credits
        {g, used, net + packs * pack_net - used * cost_per_credit}
      end

    for {g, share, _, _} <- @groups do
      rows = Enum.filter(all, &(elem(&1, 0) == g))
      margins = rows |> Enum.map(&elem(&1, 2)) |> Enum.sort()
      used = rows |> Enum.map(&elem(&1, 1)) |> Enum.sort()

      IO.puts(
        "| #{g} | #{round(share * 100)} % | #{pct(used, 0.5)} | #{money(pct(margins, 0.05))} | #{money(pct(margins, 0.5))} | #{money(pct(margins, 0.95))} |"
      )
    end

    margins = all |> Enum.map(&elem(&1, 2)) |> Enum.sort()

    unused =
      all
      |> Enum.map(fn {_, u, _} -> max(0, plan_credits - u) end)
      |> Enum.sum()
      |> div(@subscribers)

    IO.puts("""
    | **todos** | 100 % | | #{money(pct(margins, 0.05))} | #{money(pct(margins, 0.5))} | #{money(pct(margins, 0.95))} |

    #{name}: #{money(cents)}, comisión #{money(fee(cents))}, neto #{money(net)}. Peor caso del plan solo (todo usado): #{money(net - plan_credits * cost_per_credit)}. Créditos del plan que vencen sin usar, en promedio: #{unused} de #{plan_credits}. Ese vencimiento es lo que separa el margen medio del peor caso: si los créditos se acumularan, el peor caso pasaría a ser el escenario de largo plazo.
    """)
  end

  defp packs do
    IO.puts(
      """
      ## Margen por recarga (usada por completo)

      | Recarga | Precio | Comisión | Neto | Costo si se usa todo | Margen |
      |---|---|---|---|---|---|
      """
      |> String.trim_trailing()
    )

    for {name, cents, pack_credits} <- @packs do
      cost = pack_credits / (1 + @markup / 100)
      net = cents - fee(cents)

      IO.puts(
        "| #{name} | #{money(cents)} | #{money(fee(cents))} | #{money(net)} | #{money(cost)} | #{money(net - cost)} |"
      )
    end

    IO.puts(
      "\nLa parte fija de la comisión pesa más en la recarga chica: en la de 500 créditos es la mitad de la comisión.\n"
    )
  end

  defp refunds do
    {_, cents, plan_credits} = @plan
    {_, pack_cents, pack_credits} = hd(@packs)
    cost_per_credit = 1.0 / (1 + @markup / 100)

    IO.puts(
      """
      ## Reembolsos con las reglas de Sandbox

      Con `lot_only` el reembolso devuelve el dinero y retira sólo los créditos que quedan en esa compra. Lo gastado ya le costó a Stabileo y queda como caso a revisar (`refund_unrecovered`). Se supone que la comisión no se devuelve.

      | Caso | Dinero devuelto | Créditos retirados | Costo de IA ya pagado | Pérdida para Stabileo |
      |---|---|---|---|---|
      """
      |> String.trim_trailing()
    )

    for {label, price, credits_total, used} <- [
          {"Stabileo+, sin uso", cents, plan_credits, 0},
          {"Stabileo+, mitad usada", cents, plan_credits, div(plan_credits, 2)},
          {"Stabileo+, todo usado", cents, plan_credits, plan_credits},
          {"Recarga 500, sin uso", pack_cents, pack_credits, 0},
          {"Recarga 500, todo usado", pack_cents, pack_credits, pack_credits}
        ] do
      ai = used * cost_per_credit

      IO.puts(
        "| #{label} | #{money(price)} | #{credits_total - used} | #{money(ai)} | #{money(fee(price) + ai)} |"
      )
    end

    IO.puts("""

    Si el 2 % de las suscripciones de un mes se reembolsara con la mitad usada, el costo sería #{money(0.02 * (fee(cents) + div(plan_credits, 2) * cost_per_credit))} por suscriptor del mes, repartido en toda la base. Las reglas de reembolso de los términos definen si eso se acepta (ver `docs/billing/sandbox-policies.md`).
    """)
  end

  defp missing do
    {_, cents, plan_credits} = @plan
    cost_per_credit = 1.0 / (1 + @markup / 100)
    used = plan_credits * 0.45
    net = cents - fee(cents)

    IO.puts(
      """
      ## Costos no informados (`missing`), con la política vigente

      | Tasa | Costo absorbido por un suscriptor que usa el 45 % (US$ / mes) | Margen de ese suscriptor |
      |---|---|---|
      """
      |> String.trim_trailing()
    )

    for rate <- [0.0, 0.005, 0.01, 0.02, 0.05] do
      absorbed = used * cost_per_credit * rate / (1 - rate)

      IO.puts(
        "| #{:erlang.float_to_binary(rate * 100, decimals: 1)} % | #{:erlang.float_to_binary(absorbed / 100, decimals: 2)} | #{money(net - used * cost_per_credit - absorbed)} |"
      )
    end

    IO.puts("""

    La tasa real se ve en el informe de costos ("Costo estimado (sin informe)"). Por debajo del 2 %, su efecto es de centavos por suscriptor.
    """)
  end
end

Economics.run()
