defmodule StabileoAi.Pricing do
  @moduledoc """
  A token of balance is one cent paid. What a request takes from the balance is what OpenRouter
  charged, scaled by what a token is worth at OpenRouter: at 10,000 micro-dollars a token the
  request costs what OpenRouter charged; at 8,000, a quarter more.
  """

  @token_micros 10_000

  @doc "The micro-dollars of balance one token is: one cent."
  def token_micros, do: @token_micros

  @doc "What a request OpenRouter charged `cost_micros` for takes from the balance, rounded up."
  def charge(cost_micros, token_value_micros) when token_value_micros > 0,
    do: div(cost_micros * @token_micros + token_value_micros - 1, token_value_micros)
end
