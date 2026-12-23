defmodule StabileoPrivacy.ErasureDiagnosticTest do
  use StabileoRepo.DataCase, async: false

  alias StabileoPrivacy.Fixtures
  alias StabileoRepo.Factory
  alias StabileoRepo.Schemas.{Account, Feedback}

  @path Path.expand("../../../../../scripts/privacy/erasure-diagnostic.sql", __DIR__)

  defp query do
    sql = File.read!(@path)
    [_, statement] = Regex.run(~r/^(WITH params AS .*?;)\s*$/ms, sql)

    statement
    |> String.trim_trailing(";")
    |> String.replace(":'account_id'", "$1::text")
    |> String.replace(":'email'", "$2::text")
  end

  defp diagnose(account_id, email) do
    %{rows: rows} = Repo.query!(query(), [account_id || "", email || ""])
    Map.new(rows, fn [k, v] -> {k, v} end)
  end

  test "reads only tables that existed before the privacy change, in a read-only transaction" do
    sql = File.read!(@path)
    assert sql =~ "BEGIN TRANSACTION READ ONLY;"
    assert sql =~ ~r/ROLLBACK;\s*$/
    refute sql =~ ~r/privacy_requests|privacy_request_tasks|erased_accounts/
    refute sql =~ ~r/\b(INSERT|UPDATE|DELETE|TRUNCATE|ALTER|DROP|CREATE)\b/
  end

  test "counts every category for one account, by id or exact email, and prints no address" do
    %{account: account} = Fixtures.populated()
    other = Fixtures.google_account()
    shared = Fixtures.assignment(account)
    Fixtures.attempt(shared, other)
    Repo.insert!(%Feedback{kind: "bug", message: "m", contact_email: account.email})
    Fixtures.meta_job(account, "completed")
    Fixtures.meta_job(account, "available", [Fixtures.other_meta_event()])

    by_id = diagnose(account.id, nil)
    by_email = diagnose(nil, "  " <> String.upcase(account.email) <> " ")

    assert by_id == by_email
    assert by_id["accounts_matched"] == "1"
    assert by_id["account_id"] == account.id
    assert by_id["projects_active"] == "1"
    assert by_id["projects_inactive"] == "1"
    assert by_id["feedback_own"] == "1"
    assert by_id["ai_requests"] == "1"
    assert by_id["ai_balance_entries"] == "2"
    assert by_id["review_ai_purchases"] == "0"
    assert by_id["review_other_students_attempts"] == "1"
    assert by_id["review_assignments_with_other_students"] == "1"
    assert by_id["conversion_jobs_meta_completed"] == "1"
    assert by_id["conversion_jobs_mixed"] == "1"
    assert by_id["review_conversion_jobs_conflict"] == "0"
    assert by_email["review_feedback_same_email_other_sender"] == "1"
    refute Enum.any?(Map.values(by_id), &(&1 =~ "@"))
  end

  test "a job matched only by the address, naming an earlier account, is a conflict as in the erasure" do
    first = Fixtures.google_account(email: "reused-diag@example.invalid")
    Fixtures.meta_job(first, "completed")
    Repo.delete!(first)
    second = Fixtures.google_account(email: "reused-diag@example.invalid")

    result = diagnose(second.id, nil)
    assert result["review_conversion_jobs_conflict"] == "1"
    refute Map.has_key?(result, "conversion_jobs_meta_completed")
  end

  test "X's activation is the account's own, and a Meta event naming two accounts is a conflict for both" do
    a = Fixtures.google_account()
    b = Fixtures.google_account()
    hash = &StabileoRepo.Schemas.ErasedAccount.hash/1

    for {worker, args} <- [
          {"XConversionSender",
           %{
             "conversions" => [
               %{
                 "conversion_id" => "activation-" <> hash.(a.id),
                 "identifiers" => [%{"hashed_email" => hash.(a.email)}]
               }
             ]
           }},
          {"MetaConversionSender",
           %{
             "events" => [
               %{"event_id" => hash.(a.id), "user_data" => %{"external_id" => hash.(b.id)}}
             ]
           }}
        ] do
      Repo.insert!(Oban.Job.new(args, worker: "StabileoMarketing.Workers." <> worker))
    end

    result = diagnose(a.id, nil)
    assert result["conversion_jobs_x_available"] == "1"
    assert result["review_conversion_jobs_conflict"] == "1"
    refute Map.has_key?(result, "conversion_jobs_meta_available")
    assert diagnose(b.id, nil)["review_conversion_jobs_conflict"] == "1"
  end

  test "an unknown address, a dotted or + alias or another domain finds nothing" do
    Fixtures.google_account(email: "ada.lovelace@example.invalid")

    for email <- [
          "adalovelace@example.invalid",
          "ada.lovelace+x@example.invalid",
          "ada.lovelace@other.invalid",
          "nobody@example.invalid"
        ] do
      result = diagnose(nil, email)
      assert result["accounts_matched"] == "0"
      assert result["account_id"] == "-"
    end
  end

  test "an id and an address naming two accounts are reported as ambiguous, with no counts" do
    a = Fixtures.google_account()
    b = Fixtures.google_account()
    result = diagnose(a.id, b.email)
    assert result["accounts_matched"] == "2"
    assert result["account_id"] == "-"
    assert result["sessions"] == "0"
  end

  test "writes nothing" do
    %{account: account} = Fixtures.populated()
    before = Repo.aggregate(Account, :count)
    diagnose(account.id, nil)
    assert Repo.aggregate(Account, :count) == before
    assert Factory.insert(:account)
  end
end
