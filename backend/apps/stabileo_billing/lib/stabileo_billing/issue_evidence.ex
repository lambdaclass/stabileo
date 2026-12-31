defmodule StabileoBilling.IssueEvidence do
  @moduledoc """
  Closing an issue only when the database proves it was superseded. One case is provable: an
  `unexpected_transaction` opened while a Stabileo+ purchase was still in progress, read as a credit
  pack, whose transaction is now a completed `subscription_first` of a plan, linked to Stabileo's
  subscription order, granted once for its period, with no other open issue. `preview/1` reads
  the evidence and changes nothing; `close/2` reads it again under a lock on the issue and closes
  only if every check still holds, audit-logged with the evidence. Anything else stays for staff.
  """

  import Ecto.Query

  alias StabileoAi.Ledger
  alias StabileoBilling.Periods
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{Account, BillingIssue, BillingTransaction}

  def preview(id) do
    with {:ok, issue} <- fetch(id, false), do: {:ok, evidence(issue)}
  end

  def close(%Account{} = admin, id) do
    StabileoBilling.Audit.run(
      admin,
      "billing.issue_close_verified",
      fn -> close_locked(admin, id) end,
      &{"billing_issue", &1.issue.id},
      &%{kind: &1.issue.kind, external_id: &1.issue.external_id, checks: &1.evidence.checks}
    )
  end

  defp close_locked(admin, id) do
    with {:ok, issue} <- fetch(id, true),
         %{closable: true} = evidence <- evidence(issue),
         {:ok, closed} <- resolve(issue, admin, evidence) do
      {:ok, %{issue: closed, evidence: evidence}}
    else
      %{closable: false} -> {:error, {:validation, %{"issue" => ["is not provably superseded"]}}}
      error -> error
    end
  end

  defp resolve(issue, admin, evidence) do
    issue
    |> BillingIssue.resolve_changeset(%{
      status: "resolved",
      resolution_note: "Verified superseded: " <> summary(evidence),
      resolved_by_id: admin.id,
      resolved_at: DateTime.utc_now() |> DateTime.truncate(:second)
    })
    |> Repo.update()
  end

  defp fetch(id, lock?) do
    with {:ok, uuid} <- cast(id) do
      query = from(i in BillingIssue, where: i.id == ^uuid)
      query = if lock?, do: lock(query, "FOR UPDATE"), else: query

      case Repo.one(query) do
        nil -> {:error, :not_found}
        %BillingIssue{status: "open"} = issue -> {:ok, issue}
        %BillingIssue{} -> {:error, {:validation, %{"status" => ["is already closed"]}}}
      end
    end
  end

  defp evidence(%BillingIssue{kind: "unexpected_transaction", entity_type: "transaction"} = issue) do
    row =
      Repo.one(
        from(t in BillingTransaction,
          where:
            t.provider == ^issue.provider and t.mode == ^issue.mode and
              t.external_id == ^issue.external_id,
          preload: [:order, price: :product]
        )
      )

    checks = checks(issue, row)

    %{
      closable: Enum.all?(checks, & &1.ok),
      checks: checks,
      transaction:
        row &&
          %{
            external_id: row.external_id,
            status: row.status,
            kind: row.kind,
            account_id: row.account_id,
            total: row.total,
            currency: row.currency,
            credits_granted_micros: row.credits_granted_micros,
            period_start: row.period_start,
            period_end: row.period_end,
            external_subscription_id: row.external_subscription_id
          }
    }
  end

  defp evidence(_issue),
    do: %{
      closable: false,
      checks: [%{check: "kind", ok: false, value: "only a superseded unexpected_transaction"}],
      transaction: nil
    }

  defp checks(issue, nil),
    do: [read_as_pack(issue), %{check: "transaction_stored", ok: false, value: nil}]

  defp checks(issue, row) do
    plan? = match?(%{product: %{kind: "plan"}}, row.price)
    credits = if plan?, do: row.price.credits * StabileoBilling.credit_micros()

    [
      read_as_pack(issue),
      %{check: "transaction_stored", ok: true, value: row.external_id},
      %{check: "completed", ok: row.status == "completed", value: row.status},
      %{check: "subscription_first", ok: row.kind == "subscription_first", value: row.kind},
      %{check: "plan_price", ok: plan?, value: row.price && row.price.product.key},
      %{
        check: "product_matches_issue",
        ok: plan? and row.price.product.key == issue.details["product"],
        value: issue.details["product"]
      },
      %{
        check: "subscription_named",
        ok: is_binary(row.external_subscription_id),
        value: row.external_subscription_id
      },
      %{
        check: "subscription_order",
        ok: match?(%{kind: "subscription", status: "completed"}, row.order),
        value: row.order && "#{row.order.kind}/#{row.order.status}"
      },
      %{
        check: "same_account",
        ok: is_nil(issue.account_id) or issue.account_id == row.account_id,
        value: row.account_id
      },
      %{
        check: "granted_once_for_period",
        ok: granted?(row) and row.credits_granted_micros == credits,
        value: row.credits_granted_micros
      },
      %{check: "no_other_open_issue", ok: others(issue) == [], value: others(issue)}
    ]
  end

  defp read_as_pack(issue),
    do: %{
      check: "read_as_pack",
      ok: issue.details["kind"] == "credit_pack" and is_binary(issue.details["product"]),
      value: issue.details["kind"]
    }

  defp granted?(
         %{
           external_subscription_id: sub,
           period_start: %DateTime{} = s,
           period_end: %DateTime{} = f
         } = row
       )
       when is_binary(sub),
       do: Ledger.granted?(row.mode, Periods.source(), Periods.key(row.provider, sub, s, f))

  defp granted?(_row), do: false

  defp others(issue) do
    Repo.all(
      from(i in BillingIssue,
        where:
          i.provider == ^issue.provider and i.mode == ^issue.mode and
            i.external_id == ^issue.external_id and i.status == "open" and i.id != ^issue.id,
        select: i.kind
      )
    )
  end

  defp summary(%{transaction: t}),
    do:
      "#{t.external_id} completed as subscription_first of #{t.external_subscription_id}, " <>
        "#{div(t.credits_granted_micros, StabileoBilling.credit_micros())} credits granted once for its period"

  defp cast(id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} -> {:ok, uuid}
      :error -> {:error, :not_found}
    end
  end
end
