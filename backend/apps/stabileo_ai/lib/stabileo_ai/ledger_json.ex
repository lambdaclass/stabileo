defmodule StabileoAi.LedgerJSON do
  @moduledoc false

  alias StabileoRepo.Schemas.AiLedgerEntry

  def entry(%AiLedgerEntry{} = entry) do
    %{
      id: entry.id,
      kind: entry.kind,
      amount_micros: entry.amount_micros,
      balance_after_micros: entry.balance_after_micros,
      ai_request_id: entry.ai_request_id,
      inserted_at: entry.inserted_at
    }
  end

  def admin_entry(%AiLedgerEntry{} = entry),
    do: entry |> entry() |> Map.merge(%{admin_id: entry.admin_id, note: entry.note})
end
