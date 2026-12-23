defmodule StabileoRepo.Schemas.PrivacyRequestTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoRepo.Factory
  alias StabileoRepo.Schemas.{ErasedAccount, PrivacyReauthUse, PrivacyRequest, PrivacyRequestTask}

  defp attrs(extra \\ %{}),
    do:
      Map.merge(
        %{
          reference: "ABCD-EFGH-JKMN",
          kind: "erasure",
          channel: "email",
          received_at: ~U[2026-03-05 10:00:00Z]
        },
        extra
      )

  test "inserts with the required fields and normalizes the contact address" do
    {:ok, request} =
      %PrivacyRequest{}
      |> PrivacyRequest.create_changeset(attrs(%{contact_email: " Ada@Example.Invalid "}))
      |> Repo.insert()

    saved = Repo.get!(PrivacyRequest, request.id)
    assert saved.status == "received"
    assert saved.contact_email == "ada@example.invalid"
    assert saved.review_reasons == []
    assert saved.results == %{}
  end

  for field <- [:reference, :kind, :channel, :received_at] do
    test "requires #{field}" do
      changeset =
        PrivacyRequest.create_changeset(%PrivacyRequest{}, Map.delete(attrs(), unquote(field)))

      assert %{unquote(field) => ["can't be blank"]} = errors_on(changeset)
    end
  end

  test "rejects an unknown kind or channel and a malformed reference or address" do
    changeset =
      PrivacyRequest.create_changeset(
        %PrivacyRequest{},
        attrs(%{kind: "x", channel: "fax", reference: "abc", contact_email: "no"})
      )

    errors = errors_on(changeset)
    assert errors.kind == ["is invalid"]
    assert errors.channel == ["is invalid"]
    assert errors.reference == ["has invalid format"]
    assert errors.contact_email == ["must be an email address"]
  end

  test "account_id and status are never cast from input" do
    account = Factory.insert(:account)

    changeset =
      PrivacyRequest.create_changeset(
        %PrivacyRequest{},
        attrs(%{account_id: account.id, status: "executed", user_id: account.id})
      )

    assert Ecto.Changeset.get_field(changeset, :account_id) == nil
    assert Ecto.Changeset.get_field(changeset, :status) == "received"
  end

  test "a duplicate reference is refused by the unique index" do
    {:ok, _} = %PrivacyRequest{} |> PrivacyRequest.create_changeset(attrs()) |> Repo.insert()

    assert {:error, changeset} =
             %PrivacyRequest{} |> PrivacyRequest.create_changeset(attrs()) |> Repo.insert()

    assert %{reference: ["has already been taken"]} = errors_on(changeset)
  end

  test "one open erasure per account; a closed one does not count" do
    account = Factory.insert(:account)

    insert = fn ref, status ->
      %PrivacyRequest{}
      |> PrivacyRequest.create_changeset(attrs(%{reference: ref}))
      |> Ecto.Changeset.change(account_id: account.id, status: status)
      |> Repo.insert()
    end

    assert {:ok, _} = insert.("AAAA-AAAA-AAAA", "closed")
    assert {:ok, _} = insert.("BBBB-BBBB-BBBB", "verified")
    assert {:error, changeset} = insert.("CCCC-CCCC-CCCC", "received")
    assert %{account_id: ["has already been taken"]} = errors_on(changeset)
  end

  test "tasks: required fields, known systems and one per system and action" do
    {:ok, request} =
      %PrivacyRequest{} |> PrivacyRequest.create_changeset(attrs()) |> Repo.insert()

    bad =
      PrivacyRequestTask.changeset(%PrivacyRequestTask{request_id: request.id}, %{
        system: "fax",
        action: "notify"
      })

    assert %{system: ["is invalid"]} = errors_on(bad)

    missing =
      PrivacyRequestTask.changeset(%PrivacyRequestTask{}, %{system: "meta", action: "notify"})

    assert %{request_id: ["can't be blank"]} = errors_on(missing)

    ok = fn ->
      PrivacyRequestTask.changeset(%PrivacyRequestTask{request_id: request.id}, %{
        system: "meta",
        action: "notify"
      })
      |> Repo.insert()
    end

    assert {:ok, _} = ok.()
    assert {:error, changeset} = ok.()
    assert %{request_id: ["has already been taken"]} = errors_on(changeset)
  end

  test "erased accounts keep only a SHA-256 of the id, unique" do
    id = Ecto.UUID.generate()
    hash = ErasedAccount.hash(id)
    assert hash =~ ~r/\A[0-9a-f]{64}\z/
    refute hash =~ id
    now = ~U[2026-12-22 00:00:00Z]

    insert = fn ->
      %ErasedAccount{}
      |> ErasedAccount.changeset(%{account_hash: hash, erased_at: now, expires_at: now})
      |> Repo.insert()
    end

    assert {:ok, _} = insert.()
    assert {:error, changeset} = insert.()
    assert %{account_hash: ["has already been taken"]} = errors_on(changeset)

    assert %{account_hash: ["has invalid format"]} =
             errors_on(
               ErasedAccount.changeset(%ErasedAccount{}, %{
                 account_hash: id,
                 erased_at: now,
                 expires_at: now
               })
             )
  end

  describe "task closing evidence" do
    defp task_changeset(attrs),
      do: PrivacyRequestTask.status_changeset(%PrivacyRequestTask{status: "pending"}, attrs)

    test "done needs a kind of evidence from its list and a note of ten characters" do
      assert %{evidence_kind: ["can't be blank"], note: ["can't be blank"]} =
               errors_on(task_changeset(%{status: "done"}))

      assert %{evidence_kind: ["is invalid"], note: ["should be at least 10 character(s)"]} =
               errors_on(
                 task_changeset(%{
                   status: "done",
                   evidence_kind: "system_not_used",
                   note: "  ok  "
                 })
               )

      assert task_changeset(%{
               status: "done",
               evidence_kind: "provider_confirmation",
               note: "Meta confirmed by ticket"
             }).valid?
    end

    test "not_applicable takes only its own reasons; failed needs the note; pending clears the evidence" do
      assert %{evidence_kind: ["is invalid"]} =
               errors_on(
                 task_changeset(%{
                   status: "not_applicable",
                   evidence_kind: "provider_confirmation",
                   note: "nothing of this"
                 })
               )

      assert task_changeset(%{
               status: "not_applicable",
               evidence_kind: "no_data_found",
               note: "Searched the mailbox"
             }).valid?

      assert %{note: ["can't be blank"]} = errors_on(task_changeset(%{status: "failed"}))

      changeset =
        PrivacyRequestTask.status_changeset(
          %PrivacyRequestTask{status: "done", evidence_kind: "system_check"},
          %{status: "pending"}
        )

      assert Ecto.Changeset.get_field(changeset, :evidence_kind) == nil
    end
  end

  test "an admin cannot write identifiers back once they are purged or the request is closed" do
    purged = %PrivacyRequest{status: "closed", identifiers_purged_at: ~U[2027-01-01 00:00:00Z]}
    closed = %PrivacyRequest{status: "rejected"}
    open = %PrivacyRequest{status: "received"}

    attrs = %{
      contact_email: "again@example.invalid",
      notes: "again",
      due_at: ~U[2027-02-01 00:00:00Z]
    }

    for request <- [purged, closed] do
      changes = PrivacyRequest.admin_changeset(request, attrs).changes
      refute Map.has_key?(changes, :contact_email)
      refute Map.has_key?(changes, :notes)
      refute Map.has_key?(changes, :due_at)
    end

    assert PrivacyRequest.admin_changeset(open, attrs).changes.contact_email ==
             "again@example.invalid"
  end

  test "deliveries need a known channel" do
    at = ~U[2026-03-06 10:00:00Z]
    request = %PrivacyRequest{received_at: ~U[2026-03-05 10:00:00Z]}
    assert PrivacyRequest.delivery_changeset(request, :answer, at, "email").valid?

    assert %{answer_channel: ["is invalid"]} =
             errors_on(PrivacyRequest.delivery_changeset(request, :answer, at, "pigeon"))
  end

  test "no delivery is dated before the request arrived, nor anything in the future" do
    request = %PrivacyRequest{received_at: ~U[2026-03-05 10:00:00Z]}
    tomorrow = DateTime.utc_now() |> DateTime.add(1, :day) |> DateTime.truncate(:second)

    for {kind, field} <- [receipt: :receipt_sent_at, answer: :answered_at] do
      early =
        PrivacyRequest.delivery_changeset(request, kind, ~U[2026-03-05 09:59:59Z], "email")

      assert %{^field => ["can't be before the request was received"]} = errors_on(early)

      late = PrivacyRequest.delivery_changeset(request, kind, tomorrow, "email")
      assert %{^field => ["can't be in the future"]} = errors_on(late)
    end

    arrival =
      PrivacyRequest.create_changeset(%PrivacyRequest{}, %{attrs() | received_at: tomorrow})

    assert %{received_at: ["can't be in the future"]} = errors_on(arrival)
  end

  test "a re-authentication code is spent once, kept as its hash" do
    hash = PrivacyReauthUse.hash("code-1")
    assert hash =~ ~r/\A[0-9a-f]{64}\z/
    now = ~U[2027-01-02 10:00:00Z]

    insert = fn ->
      %PrivacyReauthUse{}
      |> PrivacyReauthUse.changeset(%{code_hash: hash, consumed_at: now})
      |> Repo.insert()
    end

    assert {:ok, _} = insert.()
    assert {:error, changeset} = insert.()
    assert %{code_hash: ["has already been taken"]} = errors_on(changeset)

    assert %{code_hash: ["can't be blank"], consumed_at: ["can't be blank"]} =
             errors_on(PrivacyReauthUse.changeset(%PrivacyReauthUse{}, %{}))

    assert %{request: ["does not exist"]} =
             errors_on(
               elem(
                 %PrivacyReauthUse{}
                 |> PrivacyReauthUse.changeset(%{
                   code_hash: PrivacyReauthUse.hash("code-2"),
                   consumed_at: now,
                   request_id: Ecto.UUID.generate()
                 })
                 |> Repo.insert(),
                 1
               )
             )
  end
end
