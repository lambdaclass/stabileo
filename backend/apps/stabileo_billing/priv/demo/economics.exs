# A labeled simulation of what plans and packs earn once AI costs are paid.
#
#     elixir apps/stabileo_billing/priv/demo/economics.exs > economics.md
#
# It reads no database and calls no provider: every figure comes from the assumptions printed at
# the top of its output, with a fixed seed, so two runs print the same report. Real figures come
# from the admin's "Costos de IA" tab once there are requests (StabileoAi.CostReport).

defmodule Economics do
  @seed {2026, 12, 18}
  @markup 50
  @credit_micros 10_000
  @fee_percent 5
  @fee_fixed_cents 50

  @price_in 3.0
  @price_out 15.0

  @operations [
    {"chat", "Consulta en el chat", {1, 1}, 6_000, 600},
    {"conversation", "Conversación (5–15 consultas con contexto que crece)", {5, 15}, 6_000, 600},
    {"build_model", "Generación de un modelo estructural", {4, 12}, 12_000, 2_500},
    {"read_plan", "Lectura de un plano (DXF, PDF o imagen)", {1, 3}, 20_000, 1_500},
    {"engineering_review", "Revisión de ingeniería", {2, 5}, 25_000, 2_000},
    {"edit_model", "Corrección de un modelo", {1, 3}, 10_000, 1_000}
  ]

  @samples 5_000
  @subscribers 2_000

  @plans [{"Pro mensual", 2_000, 1_000}]
  @packs [{"500 créditos", 1_000, 500}, {"1500 créditos", 2_500, 1_500}]

  def run do
    :rand.seed(:exsss, @seed)

    IO.puts("""
    # Economía de los créditos de IA: simulación etiquetada

    > **Simulación.** No usa datos de usuarios ni llama a ningún proveedor. Los precios, el tamaño de las consultas y el uso por suscriptor son supuestos, y cambian el resultado. Los precios de Stabileo son los valores de prueba del catálogo Sandbox, no precios aprobados.

    ## Supuestos

    | Supuesto | Valor |
    |---|---|
    | Precio del modelo (hipotético) | US$ #{@price_in} por millón de tokens de entrada, US$ #{@price_out} por millón de salida |
    | Recargo sobre el costo (`ai_markup_percent`) | #{@markup} % |
    | Un crédito | 1 centavo de saldo (#{@credit_micros} micro-dólares) |
    | Comisión del cobro (supuesta, como en el simulador) | #{@fee_percent} % + US$ #{@fee_fixed_cents / 100} por transacción |
    | Tamaño de cada consulta | log-normal alrededor de la mediana indicada, desvío 0,6 |
    | Muestras por operación | #{@samples} |
    | Suscriptores simulados | #{@subscribers} |
    | Semilla | #{inspect(@seed)} |
    """)

    operations()
    subscriptions()
    packs()
    rounding()
    missing()
  end

  defp lognormal(median), do: max(1, round(median * :math.exp(0.6 * :rand.normal())))

  defp call_cost(input, output), do: round((input * @price_in + output * @price_out) / 1.0)

  defp charge(cost_micros), do: div(cost_micros * (100 + @markup) + 99, 100)

  defp sample({_key, _label, {lo, hi}, in_median, out_median}) do
    calls = lo + :rand.uniform(hi - lo + 1) - 1

    Enum.reduce(1..calls, {0, 0}, fn n, {cost, charged} ->
      context = if calls > 1, do: in_median * (1 + 0.15 * (n - 1)), else: in_median
      c = call_cost(lognormal(context), lognormal(out_median))
      {cost + c, charged + charge(c)}
    end)
  end

  defp pct(sorted, p), do: Enum.at(sorted, max(0, ceil(p * length(sorted)) - 1))

  defp usd(micros), do: :erlang.float_to_binary(micros / 1_000_000, decimals: 4)
  defp credits(micros), do: :erlang.float_to_binary(micros / @credit_micros, decimals: 1)

  defp operations do
    IO.puts(
      """
      ## Costo por operación

      Costo para Stabileo (lo que cobraría el proveedor) y créditos que descuenta, por operación completa. Los percentiles son por operación, no por llamada.

      | Operación | Costo p50 | p90 | p95 | p99 (US$) | Créditos p50 | p95 | p99 |
      |---|---|---|---|---|---|---|---|
      """
      |> String.trim_trailing()
    )

    medians =
      for op = {_key, label, _, _, _} <- @operations do
        runs = for _ <- 1..@samples, do: sample(op)
        costs = runs |> Enum.map(&elem(&1, 0)) |> Enum.sort()
        charged = runs |> Enum.map(&elem(&1, 1)) |> Enum.sort()

        IO.puts(
          "| #{label} | #{usd(pct(costs, 0.5))} | #{usd(pct(costs, 0.9))} | #{usd(pct(costs, 0.95))} | #{usd(pct(costs, 0.99))} | " <>
            "#{credits(pct(charged, 0.5))} | #{credits(pct(charged, 0.95))} | #{credits(pct(charged, 0.99))} |"
        )

        {label, pct(charged, 0.5)}
      end

    {_name, _cents, plan_credits} = hd(@plans)

    IO.puts(
      """

      ### Qué alcanza con los #{plan_credits} créditos del plan Pro (consultas típicas, p50)

      | Operación | Veces por mes |
      |---|---|
      """
      |> String.trim_trailing()
    )

    for {label, micros} <- medians,
        do: IO.puts("| #{label} | #{div(plan_credits * @credit_micros, micros)} |")

    IO.puts("")
  end

  defp fee(cents), do: div(cents * @fee_percent, 100) + @fee_fixed_cents

  defp usage_share do
    case :rand.uniform(10) do
      n when n <= 4 -> :rand.uniform() * 0.2
      n when n <= 8 -> 0.2 + :rand.uniform() * 0.5
      _ -> 0.7 + :rand.uniform() * 0.3
    end
  end

  defp subscriptions do
    IO.puts(
      """
      ## Margen por suscripción

      Cada suscriptor usa una parte de los créditos del mes y el resto vence (sin acumulación). Se suponen tres grupos: 40 % uso bajo (0–20 % de los créditos), 40 % medio (20–70 %) y 20 % alto (70–100 %). El costo de un crédito usado es 1 centavo ÷ 1,#{@markup}.

      | Plan | Precio | Comisión | Neto | Margen p5 | p50 | p95 | Peor caso (todo usado) | Créditos vencidos (promedio) |
      |---|---|---|---|---|---|---|---|---|
      """
      |> String.trim_trailing()
    )

    for {name, cents, plan_credits} <- @plans do
      net = cents - fee(cents)
      cost_per_credit = 1.0 / (1 + @markup / 100)

      rows =
        for _ <- 1..@subscribers do
          used = round(plan_credits * usage_share())
          {net - used * cost_per_credit, plan_credits - used}
        end

      margins = rows |> Enum.map(&elem(&1, 0)) |> Enum.sort()
      unused = rows |> Enum.map(&elem(&1, 1)) |> Enum.sum() |> Kernel./(@subscribers)
      worst = net - plan_credits * cost_per_credit

      IO.puts(
        "| #{name} | #{money(cents)} | #{money(fee(cents))} | #{money(net)} | #{money(pct(margins, 0.05))} | #{money(pct(margins, 0.5))} | #{money(pct(margins, 0.95))} | #{money(worst)} | #{round(unused)} |"
      )
    end

    IO.puts("""

    Los créditos que vencen sin usarse son costo que Stabileo no paga: con el uso supuesto, el margen medio queda muy por encima del peor caso. Ese margen depende del vencimiento mensual. Si los créditos del plan se acumularan, el peor caso pasaría a ser el escenario esperado a largo plazo.
    """)
  end

  defp packs do
    IO.puts(
      """
      ## Margen por recarga

      Una recarga se supone usada por completo (es la peor hipótesis para Stabileo).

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

    IO.puts("""

    La parte fija de la comisión pesa más en las recargas chicas: en la de 500 créditos es la mitad de la comisión.
    """)
  end

  defp rounding do
    requests = 100_000

    {exact, charged} =
      Enum.reduce(1..requests, {0.0, 0}, fn _, {e, c} ->
        cost = call_cost(lognormal(6_000), lognormal(600))
        {e + cost * (1 + @markup / 100), c + charge(cost)}
      end)

    IO.puts("""
    ## Redondeo

    El saldo se descuenta en micro-dólares, redondeando cada consulta hacia arriba al micro-dólar (`StabileoAi.Pricing.charge/2`). Los créditos se muestran con decimales y no se redondean al cobrar.

    | Consultas | Cobrado exacto | Cobrado con redondeo | Diferencia total | Por consulta |
    |---|---|---|---|---|
    | #{requests} | US$ #{usd(round(exact))} | US$ #{usd(charged)} | US$ #{usd(charged - round(exact))} | ≤ 1 micro-dólar |

    El redondeo es despreciable: menos de un dólar cada cien mil consultas. Los reembolsos parciales redondean hacia abajo cada uno, y el último que completa el total devuelve el resto, así que no queda residuo (`refunds_test.exs`).
    """)
  end

  defp missing do
    IO.puts(
      """
      ## Costos que el proveedor no informa (`missing`)

      Con la política vigente, una consulta cuyo costo nunca llega queda `missing` y **no se cobra**. Stabileo paga al proveedor igual. El efecto es una pérdida proporcional a la tasa de consultas sin costo. No cambia la política; sólo la mide.

      | Tasa de `missing` | Costo absorbido por un suscriptor que usa el 45 % (US$ / mes) | Margen de ese suscriptor en el plan Pro |
      |---|---|---|
      """
      |> String.trim_trailing()
    )

    {_name, cents, plan_credits} = hd(@plans)
    cost_per_credit = 1.0 / (1 + @markup / 100)
    used = plan_credits * 0.45
    net = cents - fee(cents)

    for rate <- [0.0, 0.005, 0.02, 0.05] do
      absorbed = used * cost_per_credit * rate / (1 - rate)

      IO.puts(
        "| #{:erlang.float_to_binary(rate * 100, decimals: 1)} % | #{:erlang.float_to_binary(absorbed / 100, decimals: 2)} | #{money(net - used * cost_per_credit - absorbed)} |"
      )
    end

    IO.puts("""

    La cola de `missing` se ve en el informe real de costos (columna "Costo estimado (sin informe)"). Mientras se mantenga por debajo del 2 %, su efecto sobre el margen es de centavos por suscriptor.
    """)
  end

  defp money(cents), do: "US$ " <> :erlang.float_to_binary(cents / 100, decimals: 2)
end

Economics.run()
