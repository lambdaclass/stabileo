defmodule StabileoAi.Pricing do
  @moduledoc false

  @doc "OpenRouter's cost plus `margin_percent`, in micro-dollars, rounded up."
  def charge(cost_micros, margin_percent),
    do: div(cost_micros * (100 + margin_percent) + 99, 100)
end
