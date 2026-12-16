defmodule StabileoAi.Pricing do
  @moduledoc """
  A token of balance is one cent paid. What a request takes from the balance is what OpenRouter
  charged plus the markup: at 50 % a request OpenRouter charged one cent for takes 1.5 tokens.
  """

  @token_micros 10_000

  @doc "The micro-dollars of balance one token is: one cent."
  def token_micros, do: @token_micros

  @doc "What a request OpenRouter charged `cost_micros` for takes from the balance, rounded up."
  def charge(cost_micros, markup_percent) when markup_percent >= 0,
    do: div(cost_micros * (100 + markup_percent) + 99, 100)
end
