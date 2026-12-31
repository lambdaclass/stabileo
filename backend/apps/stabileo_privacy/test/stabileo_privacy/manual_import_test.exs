defmodule StabileoPrivacy.ManualImportTest do
  use StabileoPrivacy.ConnCase, async: false

  alias StabileoPrivacy.{Drill, Fixtures, Ledger, ManualImport, Register, Restore, Tasks}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{Account, AdminAction, ErasedAccount, PrivacyRequest}

  @reference "MANU-ALER-ASE2"
  @received "2026-12-01T10:30:00Z"
  @erased "2026-12-02T09:00:00Z"

  setup do
    Drill.configure()
    Drill.register()
  end

  defp evidence(hash, attrs \\ %{}) do
    Repo.insert!(%AdminAction{
      action: "privacy.manual_erasure",
      target_type: "privacy_request",
      details:
        Map.merge(
          %{
            "reference" => @reference,
            "account_hash" => hash,
            "received_at" => @received,
            "erased_at" => @erased,
            "conversions" => [
              %{"id" => 1, "platform" => "meta", "state" => "completed", "alone" => true},
              %{"id" => 2, "platform" => "x", "state" => "completed", "alone" => false}
            ]
          },
          attrs
        )
    })
  end

  defp hash, do: ErasedAccount.hash(Ecto.UUID.generate())

  test "imports a committed erasure with its reception, deadline, tasks and ledger entry, once" do
    hash = hash()
    evidence(hash)

    assert {:ok, request} = ManualImport.run(@reference, hash)
    assert request.status == "executed"
    assert request.received_at == ~U[2026-12-01 10:30:00Z]
    assert request.executed_at == ~U[2026-12-02 09:00:00Z]

    assert request.due_at ==
             StabileoPrivacy.Deadlines.default_due("erasure", request.received_at)

    tasks = Tasks.list(request.id)
    assert Enum.find(tasks, &(&1.system == "meta")).action == "notify"
    x = Enum.find(tasks, &(&1.system == "x"))
    assert x.action == "verify"
    assert x.details["unproven_before"] == 1

    assert {:ok, entries} = Ledger.read()
    assert [%{"account_hash" => ^hash}] = Ledger.latest(entries)

    assert {:ok, again} = ManualImport.run(@reference, hash)
    assert again.id == request.id
    assert length(Tasks.list(request.id)) == length(tasks)
    assert Ledger.read() == {:ok, entries}
  end

  test "a rehearsal leaves no evidence, so nothing is imported and a later reconcile erases nobody" do
    account = Fixtures.google_account()

    assert {:error, :not_committed} =
             ManualImport.run(@reference, ErasedAccount.hash(account.id))

    assert Repo.aggregate(PrivacyRequest, :count) == 0
    assert {:ok, []} = Ledger.read()
    assert {:ok, %{replayed: 0}} = Restore.reconcile()
    assert Repo.get(Account, account.id).is_active
  end

  test "the hash of an account that exists is refused even with evidence, and reconciling keeps it" do
    account = Fixtures.google_account()
    hash = ErasedAccount.hash(account.id)
    evidence(hash)

    assert {:error, :account_exists} = ManualImport.run(@reference, hash)
    assert Repo.aggregate(PrivacyRequest, :count) == 0
    assert {:ok, %{replayed: 0}} = Restore.reconcile()
    assert Repo.get(Account, account.id).is_active
  end

  test "contradictory references, hashes and dates are refused" do
    hash = hash()
    row = evidence(hash)

    assert {:error, :invalid_hash} = ManualImport.run(@reference, "nope")
    assert {:error, :invalid_reference} = ManualImport.run("manual", hash)
    assert {:error, :evidence_conflict} = ManualImport.run(@reference, hash())
    assert {:error, :evidence_conflict} = ManualImport.run("OTHE-RREF-ERNC", hash)

    for bad <- [
          %{"received_at" => "2099-01-01T00:00:00Z"},
          %{"erased_at" => "2099-01-01T00:00:00Z"},
          %{"received_at" => "2026-12-03T00:00:00Z"},
          %{"received_at" => nil}
        ] do
      row |> Ecto.Changeset.change(details: Map.merge(row.details, bad)) |> Repo.update!()
      assert {:error, :invalid_dates} = ManualImport.run(@reference, hash)
    end

    Repo.update!(Ecto.Changeset.change(Repo.reload!(row), details: row.details))

    Repo.insert!(%PrivacyRequest{
      reference: @reference,
      kind: "access",
      channel: "email",
      received_at: ~U[2026-12-01 00:00:00Z]
    })

    assert {:error, :reference_conflict} = ManualImport.run(@reference, hash)
    assert {:ok, []} = Ledger.read()
  end

  test "a failure in the tasks imports nothing, nor without a register, and the next call does it all" do
    hash = hash()
    evidence(hash)

    Repo.query!(
      "CREATE FUNCTION fail_task() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected'; END $$"
    )

    Repo.query!(
      "CREATE TRIGGER fail_task BEFORE INSERT ON privacy_request_tasks FOR EACH ROW EXECUTE FUNCTION fail_task()"
    )

    assert_raise Postgrex.Error, ~r/injected/, fn -> ManualImport.run(@reference, hash) end
    assert Repo.aggregate(PrivacyRequest, :count) == 0
    Repo.query!("DROP TRIGGER fail_task ON privacy_request_tasks")

    key = Drill.config()[:key]
    Drill.put(key: nil)
    assert {:error, :register_unconfigured} = ManualImport.run(@reference, hash)
    assert Repo.aggregate(PrivacyRequest, :count) == 0
    Drill.put(key: key)

    assert {:ok, request} = ManualImport.run(@reference, hash)
    assert [only] = Repo.all(PrivacyRequest)
    assert only.id == request.id
    assert {:ok, entries} = Ledger.read()
    assert [%{"reference" => @reference, "stage" => "final"} = state] = Ledger.latest(entries)
    refute state["uncertain"]
    assert Ledger.coverage(request) == "unconfirmed"
    assert :ok = Register.sync()
    assert Ledger.coverage(request) == "recorded"
  end
end
