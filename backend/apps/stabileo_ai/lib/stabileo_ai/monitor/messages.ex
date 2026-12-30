defmodule StabileoAi.Monitor.Messages do
  @moduledoc """
  The words of an alert outside the admin site, in Spanish or English. Figures and categories
  only: never a key, its name, a person or what OpenRouter wrote.
  """

  alias StabileoRepo.Schemas.AiProviderAlert

  @environments %{
    "es" => %{"production" => "producción", "staging" => "staging"},
    "en" => %{"production" => "production", "staging" => "staging"}
  }

  def compose(event, environment, alerts, language) do
    urgent? =
      event == "escalated" or
        (event == "raised" and Enum.any?(alerts, &(&1.severity == "critical")))

    %{
      title: title(event, urgent?, place(environment, language), language),
      body: alerts |> Enum.map_join("\n", &("• " <> line(event, &1, language))),
      urgent?: urgent?
    }
  end

  def test(environment, language) do
    place = place(environment, language)

    case language do
      "en" ->
        %{
          title: "Stabileo AI #{place}: test",
          body: "This is a test of the alert channel. Nothing is wrong.",
          urgent?: false
        }

      _ ->
        %{
          title: "Stabileo AI #{place}: prueba",
          body: "Esta es una prueba del canal de avisos. No pasa nada.",
          urgent?: false
        }
    end
  end

  @doc "What became of a change of the limit, for whoever was not looking."
  def limit_change(change, raised, language) do
    place = place(change.environment, language)
    from = if change.previous_micros, do: usd(change.previous_micros), else: no_limit(language)
    to = usd(change.requested_micros)
    raised = if change.origin == "automatic" and raised > 0, do: usd(raised)

    {title, body} = change_words(language, change, from, to, raised)

    %{
      title: "Stabileo AI #{place}: #{title}",
      body: body,
      urgent?: change.status != "confirmed" and change.origin == "automatic"
    }
  end

  defp no_limit("en"), do: "no limit"
  defp no_limit(_language), do: "sin límite"

  defp change_words("en", %{status: "confirmed", origin: "automatic"}, from, to, raised),
    do:
      {"limit raised",
       "OpenRouter's limit went from #{from} to #{to}, as authorised. #{raised} raised this period. It stays there when the period renews."}

  defp change_words("en", %{status: "confirmed"}, from, to, _raised),
    do: {"limit changed", "OpenRouter's limit went from #{from} to #{to}, from the admin site."}

  defp change_words("en", _change, from, to, _raised),
    do:
      {"limit not changed",
       "The change of OpenRouter's limit from #{from} to #{to} was not made or could not be confirmed. Check it at OpenRouter."}

  defp change_words(_es, %{status: "confirmed", origin: "automatic"}, from, to, raised),
    do:
      {"límite ampliado",
       "El límite de OpenRouter pasó de #{from} a #{to}, según lo autorizado. Van #{raised} ampliados en este período. Queda así cuando se renueve."}

  defp change_words(_es, %{status: "confirmed"}, from, to, _raised),
    do: {"límite cambiado", "El límite de OpenRouter pasó de #{from} a #{to}, desde el Admin."}

  defp change_words(_es, _change, from, to, _raised),
    do:
      {"límite sin cambiar",
       "El cambio del límite de OpenRouter de #{from} a #{to} no se hizo o no se pudo confirmar. Revisalo en OpenRouter."}

  defp place(environment, language), do: @environments[language][environment] || environment

  defp title("cleared", _urgent?, place, "en"), do: "Stabileo AI #{place}: recovered"
  defp title("cleared", _urgent?, place, _), do: "Stabileo AI #{place}: recuperado"
  defp title("escalated", _urgent?, place, "en"), do: "Stabileo AI #{place}: critical, unanswered"
  defp title("escalated", _urgent?, place, _), do: "Stabileo AI #{place}: crítico, sin respuesta"
  defp title(_event, true, place, "en"), do: "Stabileo AI #{place}: critical"
  defp title(_event, true, place, _), do: "Stabileo AI #{place}: crítico"
  defp title(_event, false, place, "en"), do: "Stabileo AI #{place}: warning"
  defp title(_event, false, place, _), do: "Stabileo AI #{place}: aviso"

  defp line("cleared", alert, "en"), do: "Over: " <> name(alert.kind, "en")
  defp line("cleared", alert, language), do: "Ya pasó: " <> name(alert.kind, language)
  defp line(_event, alert, "en"), do: en(alert)
  defp line(_event, alert, _language), do: es(alert)

  @names %{
    "usage" => {"uso del límite", "use of the limit"},
    "reserve" => {"reserva insuficiente", "reserve too small"},
    "projection" => {"agotamiento previsto", "limit expected to run out"},
    "balance" => {"saldo de la cuenta", "account balance"},
    "recharge" => {"recarga automática que no entró", "automatic recharge that did not come in"},
    "refused" => {"pedidos rechazados por nuestra cuenta", "requests refused over our account"},
    "provider" => {"fallas del proveedor", "provider failures"},
    "credential" => {"clave rechazada", "key refused"},
    "stale" => {"sin lecturas", "no readings"},
    "spike" => {"pico de gasto", "spending spike"},
    "expiry" => {"vencimiento de la clave", "key expiry"},
    "peer" => {"el otro entorno no contesta", "the other environment does not answer"},
    "raise" => {"ampliación automática frenada", "automatic raise stopped"}
  }

  def kinds, do: Map.keys(@names)

  defp name(kind, "en"), do: @names |> Map.fetch!(kind) |> elem(1)
  defp name(kind, _language), do: @names |> Map.fetch!(kind) |> elem(0)

  defp es(%AiProviderAlert{kind: "usage", level: 100, details: d}),
    do: "El límite de #{usd(d["limit_micros"])} se agotó. OpenRouter rechaza los pedidos."

  defp es(%AiProviderAlert{kind: "usage", details: d}),
    do:
      "Se usó el #{percent(d["used_percent"])} del límite de #{usd(d["limit_micros"])}. Quedan #{usd(d["remaining_micros"])}."

  defp es(%AiProviderAlert{kind: "reserve", details: d}),
    do:
      "Quedan #{usd(d["remaining_micros"])} y la reserva para llegar a intervenir es de #{usd(d["reserve_micros"])}."

  defp es(%AiProviderAlert{kind: "projection", details: d}),
    do:
      "Al ritmo actual el límite se agota en #{hours(d["hours_left"], "es")}, antes de renovarse."

  defp es(%AiProviderAlert{kind: "balance", details: %{"declared" => true}, level: 2}),
    do: "Se declaró que la cuenta de OpenRouter está sin saldo."

  defp es(%AiProviderAlert{kind: "balance", details: %{"declared" => true}}),
    do: "Se declaró que a la cuenta de OpenRouter le queda poco saldo."

  defp es(%AiProviderAlert{kind: "balance", level: 2}),
    do: "La cuenta de OpenRouter se quedó sin saldo. Afecta a todas las claves."

  defp es(%AiProviderAlert{kind: "balance", details: d}),
    do:
      "A la cuenta de OpenRouter le quedan #{usd(d["balance_micros"])}, por debajo de la reserva de #{usd(d["reserve_micros"])}."

  defp es(%AiProviderAlert{kind: "recharge", details: d}),
    do:
      "El saldo (#{usd(d["balance_micros"])}) sigue por debajo del umbral de recarga hace más de una hora. Revisá el medio de pago en OpenRouter."

  defp es(%AiProviderAlert{kind: "refused", details: d}),
    do:
      "OpenRouter rechazó #{d["requests"]} pedidos por nuestra cuenta: #{category(d["category"], "es")}."

  defp es(%AiProviderAlert{kind: "provider", details: d}),
    do: "#{d["requests"]} pedidos fallaron en 15 minutos: #{category(d["category"], "es")}."

  defp es(%AiProviderAlert{kind: "credential"}),
    do: "OpenRouter rechaza nuestra clave. Stabileo AI no puede contestar."

  defp es(%AiProviderAlert{kind: "stale", level: 1}),
    do:
      "Hace más de una hora que no se puede leer el consumo. Los pedidos siguen saliendo, sin vigilancia."

  defp es(%AiProviderAlert{kind: "stale"}),
    do: "Hace más de 15 minutos que no se puede leer el consumo."

  defp es(%AiProviderAlert{kind: "spike", details: d}),
    do:
      "En la última hora se gastaron #{usd(d["last_hour_micros"])}, contra #{usd(d["usual_hour_micros"])} de una hora habitual."

  defp es(%AiProviderAlert{kind: "expiry", details: d}),
    do: "La clave de OpenRouter vence el #{day(d["expires_at"])}."

  defp es(%AiProviderAlert{kind: "peer", details: d}),
    do: "Hace más de una hora que #{d["environment"]} no contesta."

  defp es(%AiProviderAlert{kind: "raise", level: 1, details: d}),
    do:
      "Hace falta ampliar el límite y la ampliación automática está frenada: #{stop(d["reason"], "es")}."

  defp es(%AiProviderAlert{kind: "raise", details: d}),
    do: "La ampliación automática del límite está frenada: #{stop(d["reason"], "es")}."

  defp en(%AiProviderAlert{kind: "usage", level: 100, details: d}),
    do: "The #{usd(d["limit_micros"])} limit has run out. OpenRouter is refusing requests."

  defp en(%AiProviderAlert{kind: "usage", details: d}),
    do:
      "#{percent(d["used_percent"])} of the #{usd(d["limit_micros"])} limit is used. #{usd(d["remaining_micros"])} left."

  defp en(%AiProviderAlert{kind: "reserve", details: d}),
    do:
      "#{usd(d["remaining_micros"])} left, under the #{usd(d["reserve_micros"])} reserve kept to act in time."

  defp en(%AiProviderAlert{kind: "projection", details: d}),
    do:
      "At the current pace the limit runs out in #{hours(d["hours_left"], "en")}, before it renews."

  defp en(%AiProviderAlert{kind: "balance", details: %{"declared" => true}, level: 2}),
    do: "The OpenRouter account was declared out of credit."

  defp en(%AiProviderAlert{kind: "balance", details: %{"declared" => true}}),
    do: "The OpenRouter account was declared low on credit."

  defp en(%AiProviderAlert{kind: "balance", level: 2}),
    do: "The OpenRouter account is out of credit. Every key is affected."

  defp en(%AiProviderAlert{kind: "balance", details: d}),
    do:
      "#{usd(d["balance_micros"])} left in the OpenRouter account, under the #{usd(d["reserve_micros"])} reserve."

  defp en(%AiProviderAlert{kind: "recharge", details: d}),
    do:
      "The balance (#{usd(d["balance_micros"])}) has been under the recharge threshold for over an hour. Check the payment method at OpenRouter."

  defp en(%AiProviderAlert{kind: "refused", details: d}),
    do:
      "OpenRouter refused #{d["requests"]} requests over our account: #{category(d["category"], "en")}."

  defp en(%AiProviderAlert{kind: "provider", details: d}),
    do: "#{d["requests"]} requests failed within 15 minutes: #{category(d["category"], "en")}."

  defp en(%AiProviderAlert{kind: "credential"}),
    do: "OpenRouter refuses our key. Stabileo AI cannot answer."

  defp en(%AiProviderAlert{kind: "stale", level: 1}),
    do: "Spending could not be read for over an hour. Requests still go out, unwatched."

  defp en(%AiProviderAlert{kind: "stale"}),
    do: "Spending could not be read for over 15 minutes."

  defp en(%AiProviderAlert{kind: "spike", details: d}),
    do:
      "#{usd(d["last_hour_micros"])} spent in the last hour, against #{usd(d["usual_hour_micros"])} in a usual one."

  defp en(%AiProviderAlert{kind: "expiry", details: d}),
    do: "The OpenRouter key expires on #{day(d["expires_at"])}."

  defp en(%AiProviderAlert{kind: "peer", details: d}),
    do: "#{d["environment"]} has not answered for over an hour."

  defp en(%AiProviderAlert{kind: "raise", level: 1, details: d}),
    do: "The limit needs raising and the automatic raise is stopped: #{stop(d["reason"], "en")}."

  defp en(%AiProviderAlert{kind: "raise", details: d}),
    do: "The automatic raise of the limit is stopped: #{stop(d["reason"], "en")}."

  @stops %{
    "not_allowed" => {"este servidor no la permite", "this server does not allow it"},
    "expired" => {"venció la autorización", "its authorisation expired"},
    "unread" => {"no se puede leer el límite", "the limit cannot be read"},
    "key_changed" => {"cambió la clave", "the key changed"},
    "changed_by_hand" =>
      {"alguien cambió el límite en OpenRouter", "somebody changed the limit at OpenRouter"},
    "no_period" => {"el límite no se renueva", "the limit does not renew"},
    "other_budget" => {"corta antes otro presupuesto", "another budget cuts first"},
    "last_failed" => {"la última no se pudo hacer", "the last one could not be made"},
    "balance_unknown" => {"no se conoce el saldo", "the balance is not known"},
    "balance_short" => {"el saldo no alcanza", "the balance does not cover it"},
    "no_history" => {"todavía no hay historia suficiente", "there is not enough history yet"},
    "spike" => {"hay un pico de gasto", "spending has spiked"},
    "period_cap" => {"se llegó al tope del período", "the period's cap was reached"},
    "authorised_maximum" =>
      {"se llegó al máximo autorizado", "the authorised maximum was reached"}
  }

  def stops, do: Map.keys(@stops)

  defp stop(reason, language) do
    {es, en} = Map.get(@stops, reason, {"otra causa", "another cause"})
    if language == "en", do: en, else: es
  end

  @categories %{
    "key_limit" => {"límite de la clave", "the key's limit"},
    "org_budget" => {"presupuesto de la organización", "the organization's budget"},
    "account_credits" => {"cuenta sin saldo", "account out of credit"},
    "funds_unknown" => {"falta de fondos", "lack of funds"},
    "credential" => {"clave rechazada", "key refused"},
    "in_flight_budget" => {"demasiado gasto simultáneo", "too much spending at once"},
    "rate_limited" => {"demasiados pedidos", "too many requests"},
    "no_provider" => {"ningún proveedor disponible", "no provider available"},
    "provider_error" => {"error del proveedor", "provider error"},
    "timeout" => {"sin respuesta a tiempo", "no answer in time"},
    "connection" => {"sin conexión", "no connection"}
  }

  defp category(category, language) do
    {es, en} = Map.get(@categories, category, {"otra causa", "another cause"})
    if language == "en", do: en, else: es
  end

  @doc "Dollars to the cent, rounded down so what is left is never overstated."
  def usd(micros) when is_integer(micros) do
    cents = Integer.floor_div(micros, 10_000)
    sign = if cents < 0, do: "-", else: ""
    cents = abs(cents)

    "#{sign}USD #{div(cents, 100)}.#{cents |> rem(100) |> Integer.to_string() |> String.pad_leading(2, "0")}"
  end

  def usd(_micros), do: "USD ?"

  defp percent(value) when is_number(value), do: "#{trunc(value)} %"
  defp percent(_value), do: "? %"

  defp hours(hours, _language) when hours < 48, do: "#{max(round(hours), 1)} h"

  defp hours(hours, "en"), do: "#{round(hours / 24)} days"
  defp hours(hours, _language), do: "#{round(hours / 24)} días"

  defp day(iso) when is_binary(iso), do: String.slice(iso, 0, 10)
  defp day(_iso), do: "?"
end
