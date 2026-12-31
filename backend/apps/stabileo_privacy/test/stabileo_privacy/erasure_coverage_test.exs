defmodule StabileoPrivacy.ErasureCoverageTest do
  use StabileoRepo.DataCase, async: false

  alias StabileoPrivacy.{Erasure, Fixtures}
  alias StabileoRepo.Schemas.{Account, ErasedAccount}

  @emptied ~w(
    account_active_days account_annotations account_milestones ai_balances ai_ledger_entries
    ai_requests consents projects sessions signup_sources
  )

  @billing ~w(
    ai_credit_allocations ai_credit_hold_events ai_credit_holds ai_credit_lots ai_scheduled_grants
    ai_spend_limits ai_spend_quotes billing_customers billing_orders billing_subscriptions
  )

  @reviewed ~w(ai_payments assignment_attempts assignments)

  @unlinked ~w(
    account_annotations.updated_by_id ad_spend.created_by_id admin_actions.admin_id
    admin_allowed_emails.added_by_id ai_ledger_entries.admin_id
    autoresearch_runs.requested_by_id autoresearch_submissions.reviewed_by_id
    billing_adjustments.account_id billing_adjustments.requested_by_id
    billing_adjustments.restored_by_id billing_issues.account_id billing_issues.resolved_by_id
    billing_refund_requests.admin_id billing_refund_requests.settled_by_id
    billing_transactions.account_id feedback.account_id institutions.created_by_id privacy_request_tasks.completed_by_id
    privacy_requests.account_id privacy_requests.assignee_id
  )

  test "every table that hangs from an account has a decided treatment" do
    keys = foreign_keys()
    owned = for {table, _column, "c"} <- keys, do: table
    unlinked = for {table, column, "n"} <- keys, do: "#{table}.#{column}"

    assert Enum.sort(owned) == Enum.sort(@emptied ++ @billing ++ @reviewed),
           "decide in StabileoPrivacy.Impact and Erasure what an erasure does with each new table"

    assert Enum.sort(unlinked) == Enum.sort(@unlinked)
    assert length(keys) == length(owned) + length(unlinked)
  end

  test "an account kept by a review keeps no row in any table that is not under review" do
    %{account: account} = Fixtures.populated()
    Fixtures.ai_payment(account, "paid")
    Fixtures.billing(account)
    emptied = @emptied ++ @billing
    for table <- emptied, do: assert(rows(table, account.id) > 0, "#{table} has no fixture")

    request = Fixtures.verified_erasure(account)
    {:ok, request} = Erasure.restrict(request)
    {:ok, request} = Erasure.execute(request)
    assert request.status == "needs_review"
    for table <- emptied, do: assert(rows(table, account.id) == 0, "#{table} kept rows")

    {:ok, done} = Erasure.resolve_review(request, "ai_purchases", "keep", "legal_obligation")
    assert done.results["profile"]["action"] == "pseudonymized"
    assert Repo.get!(Account, account.id).email =~ "@erased.invalid"
    for table <- emptied, do: assert(rows(table, account.id) == 0, "#{table} kept rows")
    assert rows("ai_payments", account.id) == 1
    assert rows("billing_transactions", account.id) == 0
    assert [%{total: 2_000, account_id: nil}] = Repo.all(StabileoRepo.Schemas.BillingTransaction)
  end

  test "looking an account up by its hash reads the index, and finds what the application hashes" do
    account = Fixtures.google_account()
    hash = ErasedAccount.hash(account.id)
    query = StabileoPrivacy.Ledger.by_hash(hash)
    assert [%Account{id: id}] = Repo.all(query)
    assert id == account.id

    Repo.query!("SET LOCAL enable_seqscan = off")
    assert Repo.explain(:all, query) =~ "accounts_id_hash_index"
  end

  defp foreign_keys do
    Repo.query!("""
    SELECT c.conrelid::regclass::text, a.attname::text, c.confdeltype::text
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.contype = 'f' AND c.confrelid = 'accounts'::regclass
    """).rows
    |> Enum.map(&List.to_tuple/1)
  end

  defp rows(table, account_id) do
    %{rows: [[n]]} =
      Repo.query!("SELECT count(*) FROM #{table} WHERE account_id = $1", [
        Ecto.UUID.dump!(account_id)
      ])

    n
  end
end
