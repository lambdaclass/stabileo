defmodule StabileoAi.Payments.Source do
  @moduledoc """
  A payment source: where a person pays for balance. The ledger knows nothing
  about it beyond its name and its ids; adding one is adding a module here.
  """

  @type checkout :: %{
          payment_id: String.t(),
          amount_cents: pos_integer(),
          email: String.t(),
          success_url: String.t(),
          cancel_url: String.t()
        }

  @type state :: %{
          status: :paid | :pending | :expired,
          amount_cents: integer() | nil,
          currency: String.t() | nil,
          external_payment_id: String.t() | nil
        }

  @type reversal :: %{
          external_id: String.t(),
          external_payment_id: String.t(),
          amount_cents: pos_integer()
        }

  @type notification ::
          {:checkout, external_id :: String.t()}
          | {:refund, reversal()}
          | {:dispute, reversal()}
          | :ignored

  @callback configured?() :: boolean()
  @callback create_checkout(checkout()) ::
              {:ok, %{external_id: String.t(), url: String.t()}} | {:error, term()}
  @callback fetch_checkout(external_id :: String.t()) :: {:ok, state()} | {:error, term()}
  @callback parse_notification(raw_body :: binary(), headers :: [{String.t(), String.t()}]) ::
              {:ok, notification()} | {:error, :invalid_signature | :invalid_payload}
end
