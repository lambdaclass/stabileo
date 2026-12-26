defmodule StabileoBilling.Workers.CloseErased do
  @moduledoc """
  Ends at the provider a subscription, or an unpaid checkout, of an account that was erased. It
  works from the provider's id alone and counts what is already ended, or unknown to the provider,
  as done. A checkout that was paid meanwhile also has its subscription ended, and an issue asks
  staff to refund it. When every attempt fails an issue asks staff to end it by hand.
  """

  use Oban.Worker, queue: :billing, max_attempts: 20

  import Ecto.Query

  alias StabileoBilling.{Cancellation, Issues}
  alias StabileoRepo.Repo

  @waiting ~w(available scheduled executing retryable)

  @doc """
  Inserted with the repo, not with Oban, because an erasure is also replayed with only the repo
  started. One job at a time per provider object.
  """
  def enqueue(what, provider, mode, external_id, account_hash) do
    args = %{
      "what" => what,
      "provider" => provider,
      "mode" => mode,
      "external_id" => external_id,
      "account_hash" => account_hash
    }

    unless Repo.exists?(from(j in waiting(), where: j.args == ^args)),
      do: args |> new() |> Repo.insert!()

    :ok
  end

  @doc "Whether something of the erased account is still to be ended at its provider."
  def pending?(account_hash) when is_binary(account_hash),
    do:
      Repo.exists?(
        from(j in waiting(), where: fragment("?->>'account_hash'", j.args) == ^account_hash)
      )

  def pending?(_none), do: false

  defp waiting,
    do: from(j in Oban.Job, where: j.worker == ^Oban.Worker.to_string(__MODULE__)) |> in_state()

  defp in_state(query), do: where(query, [j], j.state in @waiting)

  @impl Oban.Worker
  def perform(%Oban.Job{args: args} = job) do
    case close(args) do
      :ok ->
        :ok

      {:error, reason} ->
        if job.attempt >= job.max_attempts, do: give_up(args, reason)
        {:error, StabileoBilling.Redact.reason(reason)}
    end
  end

  defp close(%{"what" => "subscription"} = args),
    do: Cancellation.end_external(args["provider"], args["mode"], args["external_id"])

  defp close(%{"what" => "checkout"} = args) do
    with {:ok, module} <- module(args) do
      case module.cancel_transaction(args["external_id"]) do
        {:ok, _canceled} -> :ok
        {:error, reason} -> settled(args, module.get_transaction(args["external_id"]), reason)
      end
    end
  end

  defp module(args) do
    with {:ok, module} <- StabileoBilling.module_for(args["provider"]),
         true <- module.mode() == args["mode"] || {:error, :other_mode},
         do: {:ok, module}
  end

  defp settled(_args, {:ok, %{"status" => "canceled"}}, _reason), do: :ok
  defp settled(_args, {:error, {:http_error, 404, _body}}, _reason), do: :ok

  defp settled(args, {:ok, %{"status" => status} = txn}, _reason)
       when status in ["paid", "completed"] do
    if is_binary(txn["subscription_id"]),
      do:
        enqueue(
          "subscription",
          args["provider"],
          args["mode"],
          txn["subscription_id"],
          args["account_hash"]
        )

    issue(args, "erased_account_payment", "transaction", %{action: "refund it"})
    :ok
  end

  defp settled(_args, _other, reason), do: {:error, reason}

  defp give_up(args, reason) do
    entity = if args["what"] == "checkout", do: "transaction", else: "subscription"

    issue(args, "erased_account_not_closed", entity, %{
      action: "end it at the provider",
      error: StabileoBilling.Redact.reason(reason)
    })
  end

  defp issue(args, kind, entity, details),
    do:
      Issues.open(
        args["provider"],
        args["mode"],
        kind,
        entity,
        args["external_id"],
        nil,
        details
      )
end
