defmodule StabileoAi.Monitor.Settings do
  @moduledoc """
  How OpenRouter's account is watched, set by staff and stored in `system_settings`. None of it
  changes anything at OpenRouter.

  `operator` is what a person declares about the account that OpenRouter does not let this server
  read. It carries when it was last confirmed, because it ages.
  """

  alias StabileoAi.Monitor
  alias StabileoAuth.AdminAudit
  alias StabileoRepo.Schemas.Account
  alias StabileoRepo.SystemSettings

  @key "ai_provider_monitor"

  @numbers %{
    "sample_minutes" => {5, 1..15},
    "intervention_hours" => {12, 1..168},
    "reserve_micros" => {2_000_000, 0..1_000_000_000_000},
    "reserve_margin_percent" => {50, 0..500},
    "spike_factor" => {4, 2..100},
    "spike_micros" => {10_000_000, 0..1_000_000_000_000},
    "escalate_minutes" => {30, 5..1440}
  }
  @production %{"production" => %{"reserve_micros" => 20_000_000}}
  @levels [70, 85, 95]
  @languages ~w(es en)

  @operator_flags ~w(payment_alerts responsible deputy)
  @operator_choices %{
    "recharge" => ~w(unknown on off),
    "balance" => ~w(unknown enough low empty)
  }
  @recharge_threshold 0..1_000_000_000_000

  @operator_defaults %{
    "recharge" => "unknown",
    "recharge_threshold_micros" => nil,
    "balance" => "unknown",
    "payment_alerts" => false,
    "responsible" => false,
    "deputy" => false,
    "confirmed_at" => nil
  }

  def current do
    stored = SystemSettings.get(@key) || %{}

    @numbers
    |> Map.new(fn {name, {default, range}} ->
      {name, number(stored[name], range, @production[Monitor.environment()][name] || default)}
    end)
    |> Map.put("levels", levels(stored["levels"]) || @levels)
    |> Map.put(
      "language",
      if(stored["language"] in @languages, do: stored["language"], else: "es")
    )
    |> Map.put("operator", operator(stored["operator"]))
  end

  defp number(value, range, _default) when is_integer(value) do
    if value in range, do: value, else: value |> max(range.first) |> min(range.last)
  end

  defp number(_value, _range, default), do: default

  defp levels([a, b, c] = levels)
       when is_integer(a) and is_integer(b) and is_integer(c) and 0 < a and a < b and b < c and
              c < 100,
       do: levels

  defp levels(_value), do: nil

  defp operator(stored) when is_map(stored),
    do: Map.merge(@operator_defaults, Map.take(stored, Map.keys(@operator_defaults)))

  defp operator(_stored), do: @operator_defaults

  @doc "Changes what `attrs` names and records it. An unknown field or a value out of range is a validation error."
  def update(%Account{} = admin, attrs, now \\ now()) when is_map(attrs) do
    current = current()

    case errors(attrs) do
      errors when errors == %{} ->
        AdminAudit.run(admin, "ai.monitor", fn -> save(current, attrs, now) end)

      errors ->
        {:error, {:validation, errors}}
    end
  end

  defp save(current, attrs, now) do
    declared = attrs["operator"]

    operator =
      if declared,
        do: current["operator"] |> Map.merge(declared) |> Map.put("confirmed_at", iso(now)),
        else: current["operator"]

    value = current |> Map.merge(attrs) |> Map.put("operator", operator)

    with {:ok, _setting} <- SystemSettings.set(@key, value, "How OpenRouter's account is watched") do
      {:ok, current(), {"settings", @key}, attrs}
    end
  end

  defp errors(attrs) do
    for {name, value} <- attrs, message = invalid(name, value), into: %{}, do: {name, [message]}
  end

  defp invalid(name, value) when is_map_key(@numbers, name) do
    {_default, range} = @numbers[name]

    unless is_integer(value) and value in range,
      do: "must be a whole number between #{range.first} and #{range.last}"
  end

  defp invalid("levels", value),
    do: unless(levels(value), do: "must be three rising percentages below 100")

  defp invalid("language", value), do: unless(value in @languages, do: "is not offered")

  defp invalid("operator", %{} = declared) do
    unless declared != %{} and
             Enum.all?(declared, fn {name, value} -> declared?(name, value) end),
           do: "is invalid"
  end

  defp invalid("operator", _value), do: "is invalid"
  defp invalid(_name, _value), do: "is not a setting"

  defp declared?(name, value) when name in @operator_flags, do: is_boolean(value)
  defp declared?("recharge_threshold_micros", nil), do: true

  defp declared?("recharge_threshold_micros", value),
    do: is_integer(value) and value in @recharge_threshold

  defp declared?(name, value) when is_map_key(@operator_choices, name),
    do: value in @operator_choices[name]

  defp declared?(_name, _value), do: false

  defp iso(at), do: at |> DateTime.truncate(:second) |> DateTime.to_iso8601()
  defp now, do: DateTime.utc_now()
end
