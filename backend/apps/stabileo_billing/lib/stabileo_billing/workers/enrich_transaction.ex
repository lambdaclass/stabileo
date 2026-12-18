defmodule StabileoBilling.Workers.EnrichTransaction do
  @moduledoc """
  Fills in the buyer's country, which a provider's notification leaves out (Paddle sends only an
  `address_id`), by reading the transaction back. It never touches credits.
  """

  use Oban.Worker,
    queue: :billing,
    max_attempts: 5,
    unique: [keys: [:transaction_id], period: 3_600]

  import Ecto.Query

  alias StabileoBilling.Paddle.Payload
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.BillingTransaction

  def enqueue(%BillingTransaction{country: nil, status: "completed", id: id}),
    do: %{"transaction_id" => id} |> new() |> Oban.insert()

  def enqueue(_row), do: :ok

  @impl Oban.Worker
  def perform(%Oban.Job{args: %{"transaction_id" => id}}) do
    with %BillingTransaction{country: nil} = row <- Repo.get(BillingTransaction, id),
         {:ok, module} <- StabileoBilling.module_for(row.provider),
         {:ok, raw} <- module.get_transaction(row.external_id),
         {:ok, %{country: country}} when is_binary(country) <- Payload.transaction(raw) do
      Repo.update_all(from(t in BillingTransaction, where: t.id == ^id and is_nil(t.country)),
        set: [country: country]
      )

      :ok
    else
      {:error, reason} -> {:error, reason}
      _ -> :ok
    end
  end
end
