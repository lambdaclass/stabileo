defmodule StabileoBilling.Issues do
  @moduledoc "What reconciliation and fulfilment raise for staff. One open issue per kind and provider id."

  import Ecto.Query

  alias StabileoAuth.AdminAudit
  alias StabileoRepo.{Listing, Repo}
  alias StabileoRepo.Schemas.{Account, BillingIssue}

  def open(provider, mode, kind, entity_type, external_id, account_id, details \\ %{}) do
    %BillingIssue{}
    |> BillingIssue.changeset(%{
      provider: provider,
      mode: mode,
      kind: kind,
      entity_type: entity_type,
      external_id: external_id,
      account_id: account_id,
      details: details
    })
    |> Repo.insert(on_conflict: :nothing)
  end

  def list(params) do
    from(i in BillingIssue, preload: [:account, :resolved_by])
    |> where([i], i.mode == ^(params["mode"] || StabileoBilling.mode()))
    |> filter_status(params["status"] || "open")
    |> filter_kind(params["kind"])
    |> Listing.paginate(params, [:inserted_at, :kind], :inserted_at, default_dir: :desc)
  end

  defp filter_status(query, "all"), do: query
  defp filter_status(query, status), do: where(query, [i], i.status == ^status)

  defp filter_kind(query, kind) when is_binary(kind) and kind != "",
    do: where(query, [i], i.kind == ^kind)

  defp filter_kind(query, _kind), do: query

  @doc "Staff close an issue with what they did. Audit-logged."
  def resolve(%Account{} = admin, id, params) do
    with {:ok, uuid} <- cast(id),
         %BillingIssue{status: "open"} = issue <-
           Repo.get(BillingIssue, uuid) || {:error, :not_found} do
      AdminAudit.run(admin, "billing.issue_resolve", fn ->
        with {:ok, issue} <-
               issue
               |> BillingIssue.resolve_changeset(%{
                 status: params["status"] || "resolved",
                 resolution_note: params["note"],
                 resolved_by_id: admin.id,
                 resolved_at: DateTime.utc_now() |> DateTime.truncate(:second)
               })
               |> Repo.update() do
          {:ok, issue, {"billing_issue", issue.id},
           %{kind: issue.kind, status: issue.status, note: issue.resolution_note}}
        end
      end)
    else
      %BillingIssue{} -> {:error, {:validation, %{"status" => ["is already closed"]}}}
      error -> error
    end
  end

  defp cast(id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} -> {:ok, uuid}
      :error -> {:error, :not_found}
    end
  end
end
