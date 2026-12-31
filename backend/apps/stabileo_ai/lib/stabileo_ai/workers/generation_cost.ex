defmodule StabileoAi.Workers.GenerationCost do
  @moduledoc """
  Charges a request cut before its answer carried the cost, with the cost OpenRouter reports for
  its generation. Asks again with a doubling wait while the report is not there; after the last
  attempt the request stays without a charge, marked `missing`, for staff to decide.
  """

  use Oban.Worker,
    queue: :ai_costs,
    max_attempts: 14,
    unique: [keys: [:request_id], period: :infinity, states: :incomplete]

  require Logger

  alias StabileoAi.{Generations, Requests}

  @doc "Queues the cost of a cut request to be asked of OpenRouter."
  def enqueue(request_id), do: %{"request_id" => request_id} |> new() |> Oban.insert()

  @impl Oban.Worker
  def backoff(%Oban.Job{attempt: attempt}), do: Integer.pow(2, attempt)

  @impl Oban.Worker
  def perform(%Oban.Job{args: %{"request_id" => id}, attempt: attempt, max_attempts: max}) do
    case Requests.pending_generation(id) do
      nil ->
        :ok

      generation_id ->
        case Generations.fetch(generation_id) do
          {:ok, report} ->
            charge(id, report)

          {:error, reason} when attempt >= max ->
            Logger.warning("AI request #{id}: no cost from OpenRouter for #{generation_id}")
            {:ok, _request} = Requests.cost_missing(id)
            {:cancel, reason}

          {:error, reason} ->
            {:error, reason}
        end
    end
  end

  defp charge(id, report) do
    case Requests.charge_generation(id, report) do
      {:ok, _request} -> :ok
      {:error, :request_erased} -> {:cancel, :request_erased}
    end
  end
end
